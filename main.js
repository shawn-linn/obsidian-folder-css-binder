const {
  Plugin,
  PluginSettingTab,
  Setting,
  Modal,
  Notice,
  MarkdownView,
  TFolder,
} = require("obsidian");

const key = (i) => "obsidian-folder-css-" + i;
function matches(path, rule) {
  if (!path || !rule.enabled) return false;
  const slash = path.lastIndexOf("/");
  const parent = slash < 0 ? "/" : path.slice(0, slash);
  return (
    parent === rule.folder ||
    (rule.deep && (rule.folder === "/" || parent.startsWith(rule.folder + "/")))
  );
}

// Parse through CSSOM and insert rules only inside a native scope.
// Never append raw snippet text to the document, even on parse errors.
function compile(text, id) {
  const source = new CSSStyleSheet();
  source.replaceSync(text);
  const out = new CSSStyleSheet();
  out.insertRule("@scope (." + id + ") to (:scope .workspace-leaf-content) {}");
  const root = out.cssRules[0];
  let count = 0,
    skipped = /@import\b/i.test(text);
  function add(input, dest) {
    for (const rule of input.cssRules) {
      if (rule instanceof CSSStyleRule) {
        // Typical Obsidian variables live on body. Rebase them on the pane.
        const copy = new CSSStyleSheet();
        copy.insertRule(rule.cssText);
        const r = copy.cssRules[0];
        let selector = r.selectorText
          .replace(/^(?:html\s+)?(?:body|html|:root)(?=[ .#:\[>]|$)/, ":scope")
          .replace(
            /^(?::scope)?\.theme-(light|dark)\b/,
            ":scope.folder-styles-$1",
          )
          .replace(/^:scope\s+(?=\.workspace-leaf-content\b)/, "");
        if (selector !== r.selectorText) r.selectorText = selector;
        dest.insertRule(r.cssText, dest.cssRules.length);
        count++;
      } else if (
        /^@(media|supports|container)\b/i.test(rule.cssText) &&
        rule.cssRules
      ) {
        const n = dest.insertRule(rule.cssText, dest.cssRules.length);
        const group = dest.cssRules[n];
        while (group.cssRules.length) group.deleteRule(0);
        add(rule, group);
      } else skipped = true;
    }
  }
  add(source, root);
  if (!count) throw Error("没有可用的普通 CSS 规则");
  return { css: root.cssText, skipped };
}

class RuleEditor extends Modal {
  constructor(tab, original) {
    super(tab.app);
    this.tab = tab;
    this.original = original;
  }
  onOpen() {
    const p = this.tab.plugin;
    const el = this.contentEl;
    this.titleEl.setText(this.original ? "编辑绑定" : "添加绑定");
    const draft = {
      ...(this.original || { folder: "", file: "", deep: true, enabled: true }),
    };
    const folders = [
      "/",
      ...this.app.vault
        .getAllLoadedFiles()
        .filter((f) => f instanceof TFolder && f.path !== "/")
        .map((f) => f.path)
        .sort((a, b) => a.localeCompare(b, "zh")),
    ];
    const picker = (label, prop, options, format) =>
      new Setting(el).setName(label).addDropdown((d) => {
        d.selectEl.style.maxWidth = "min(58vw, 310px)";
        d.addOption("", "请选择");
        for (const option of options) d.addOption(option, format(option));
        if (!options.includes(draft[prop])) draft[prop] = "";
        d.setValue(draft[prop]).onChange((v) => {
          draft[prop] = v;
          update();
        });
      });
    picker("文件夹", "folder", folders, (x) => (x === "/" ? "整个仓库 /" : x));
    picker(
      "CSS 文件",
      "file",
      p.files,
      (x) => x + (p.global(x) ? "（全局）" : ""),
    );
    const hint = el.createEl("p", { cls: "setting-item-description" });
    new Setting(el)
      .setName("包含子文件夹")
      .addToggle((t) =>
        t.setValue(draft.deep).onChange((v) => (draft.deep = v)),
      );
    const buttons = new Setting(el);
    buttons.addButton((b) =>
      b.setButtonText("取消").onClick(() => this.close()),
    );
    let save;
    buttons.addButton((b) => {
      save = b;
      b.setButtonText("保存")
        .setCta()
        .onClick(() => {
          if (
            p.rules.some(
              (r) =>
                r !== this.original &&
                r.folder === draft.folder &&
                r.file === draft.file,
            )
          ) {
            new Notice("此文件夹已绑定该 CSS，请编辑已有规则。");
            return;
          }
          if (this.original) Object.assign(this.original, draft);
          else p.rules.push(draft);
          this.close();
          this.tab.commit();
        });
    });
    function update() {
      const global = p.global(draft.file);
      hint.setText(
        global
          ? "此文件已全局启用。请先在「外观 → CSS 样式代码片段」关闭它，或另存一份新 CSS 并刷新列表。"
          : "可以重复添加绑定，让同一文件夹使用多个样式。",
      );
      save.setDisabled(!draft.folder || !draft.file || global);
    }
    update();
  }
  onClose() {
    this.contentEl.empty();
  }
}

class FolderTab extends PluginSettingTab {
  async commit() {
    const p = this.plugin;
    await p.persist();
    this.display();
  }
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const el = this.containerEl,
      p = this.plugin;
    el.empty();
    new Setting(el)
      .setName("文件夹与 CSS 绑定")
      .setHeading()
      .addButton((b) =>
        b.setButtonText("刷新").onClick(async () => {
          await p.reload();
          this.display();
        }),
      )
      .addButton((b) =>
        b
          .setButtonText("添加绑定")
          .setCta()
          .onClick(() => new RuleEditor(this).open()),
      );
    el.createEl("p", {
      cls: "setting-item-description",
      text:
        "将 CSS 放入 " +
        p.dir +
        "/，保持该片段在「外观」中关闭。刷新后即可绑定，阅读和编辑视图都会生效。",
    });
    if (!p.rules.length)
      el.createEl("p", { text: "尚未绑定样式。点击「添加绑定」开始。" });
    for (const r of p.rules) {
      const warn =
        !this.app.vault.getAbstractFileByPath(r.folder) && r.folder !== "/"
          ? "找不到文件夹"
          : !p.files.includes(r.file)
            ? "找不到 CSS"
            : p.global(r.file)
              ? "全局已启用，局部规则暂停"
              : p.warnings.get(r.file);
      const row = new Setting(el)
        .setName(r.folder + "  →  " + r.file)
        .setDesc(
          [
            r.deep ? "含子文件夹" : "仅当前文件夹",
            !r.enabled ? "已停用" : "",
            warn,
          ]
            .filter(Boolean)
            .join(" · "),
        );
      row.nameEl.style.overflowWrap = "anywhere";
      row
        .addToggle((t) =>
          t.setValue(r.enabled).onChange((v) => {
            r.enabled = v;
            this.commit();
          }),
        )
        .addExtraButton((b) =>
          b
            .setIcon("pencil")
            .setTooltip("编辑绑定")
            .onClick(() => new RuleEditor(this, r).open()),
        )
        .addExtraButton((b) =>
          b
            .setIcon("trash-2")
            .setTooltip("删除绑定，保留文件")
            .onClick(() => {
              const modal = new Modal(this.app);
              modal.titleEl.setText("删除这条绑定？");
              modal.contentEl.createEl("p", {
                text: r.folder + " → " + r.file + "。笔记和 CSS 文件都会保留。",
              });
              new Setting(modal.contentEl)
                .addButton((c) =>
                  c.setButtonText("取消").onClick(() => modal.close()),
                )
                .addButton((c) =>
                  c
                    .setButtonText("删除绑定")
                    .setWarning()
                    .onClick(() => {
                      p.rules = p.rules.filter((x) => x !== r);
                      modal.close();
                      this.commit();
                    }),
                );
              modal.open();
            }),
        );
    }
    new Setting(el).setName("可用样式").setHeading();
    el.createEl("p", {
      text: p.files.filter((f) => !p.global(f)).join("、") || "暂无局部样式",
    });
    el.createEl("p", {
      cls: "setting-item-description",
      text:
        "全局启用 · " + (p.files.filter((f) => p.global(f)).join("、") || "无"),
    });
    el.createEl("p", {
      cls: "setting-item-description",
      text: "按列表顺序加载，冲突时遵循 CSS 优先级。仅绑定可信的本地样式。支持普通选择器及媒体查询，跳过 @import、字体声明和全局动画定义。",
    });
  }
}

module.exports = class FolderCSSBinder extends Plugin {
  async onload() {
    const { workspace, vault } = this.app;
    this.dir = vault.configDir + "/snippets";
    const data = await this.loadData();
    this.rules = Array.isArray(data?.rules) ? data.rules : [];
    this.files = [];
    this.globals = new Set();
    this.warnings = new Map();
    this.styles = new Map();
    this.views = new Set();
    this.generation = 0;
    this.css = "";
    this.queue = Promise.resolve();
    this.tab = new FolderTab(this.app, this);
    this.addSettingTab(this.tab);
    this.addCommand({
      id: "refresh",
      name: "刷新文件夹样式",
      callback: async () => {
        await this.reload();
        new Notice("已刷新文件夹样式");
      },
    });
    const sync = () => this.sync();
    for (const event of [
      "file-open",
      "active-leaf-change",
      "layout-change",
      "window-open",
      "window-close",
    ])
      this.registerEvent(workspace.on(event, sync));
    this.registerEvent(
      vault.on("rename", (file, old) => {
        let changed = false;
        if (file instanceof TFolder)
          for (const r of this.rules) {
            if (r.folder === old || r.folder.startsWith(old + "/")) {
              r.folder = file.path + r.folder.slice(old.length);
              changed = true;
            }
          }
        if (changed)
          this.persist().then(() => {
            if (this.tab.containerEl?.isConnected) this.tab.display();
          });
        sync();
      }),
    );
    this.registerEvent(vault.on("delete", sync));
    const refresh = () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(async () => {
        await this.reload();
        if (this.tab.containerEl?.isConnected) this.tab.display();
      }, 350);
    };
    this.registerEvent(
      vault.on("raw", (path) => {
        if (
          typeof path === "string" &&
          (path.startsWith(this.dir + "/") ||
            path === vault.configDir + "/appearance.json")
        )
          refresh();
      }),
    );
    this.registerEvent(workspace.on("css-change", refresh));
    workspace.onLayoutReady(() => this.reload());
    await this.reload();
  }
  global(file) {
    return this.globals.has(file);
  }
  async persist() {
    const data = JSON.parse(JSON.stringify({ rules: this.rules }));
    this.queue = this.queue
      .then(() => this.saveData(data))
      .catch((e) => new Notice("保存样式绑定失败：" + e.message));
    await Promise.all([this.queue, this.reload()]);
  }
  async reload() {
    const gen = ++this.generation;
    const v = this.app.vault,
      adapter = v.adapter;
    try {
      const files = (
        (await adapter.exists(this.dir))
          ? (await adapter.list(this.dir)).files
          : []
      )
        .map((f) => f.split("/").pop())
        .filter((f) => /\.css$/i.test(f))
        .sort();
      const config = v.configDir + "/appearance.json";
      const appearance = (await adapter.exists(config))
        ? JSON.parse(await adapter.read(config))
        : {};
      const globals = new Set(
        (appearance.enabledCssSnippets || []).map((f) => f + ".css"),
      );
      const warnings = new Map(),
        cache = new Map(),
        parts = [];
      for (const [i, r] of this.rules.entries()) {
        if (!r.enabled || !files.includes(r.file) || globals.has(r.file))
          continue;
        try {
          if (!cache.has(r.file))
            cache.set(r.file, await adapter.read(this.dir + "/" + r.file));
          const text = cache.get(r.file);

          const { css, skipped } = compile(text, key(i));
          parts.push(css);
          if (skipped) warnings.set(r.file, "已跳过全局指令");
        } catch (e) {
          warnings.set(r.file, "样式未加载：" + e.message);
        }
      }
      if (this.dead || gen !== this.generation) return;
      this.files = files;
      this.globals = globals;
      this.warnings = warnings;
      this.css = parts.join("\n");
      this.sync();
    } catch (e) {
      if (!this.dead) new Notice("读取样式目录失败：" + e.message);
    }
  }
  clean(el) {
    for (const name of [...el.classList])
      if (
        /^obsidian-folder-css-\d+$/.test(name) ||
        ["folder-styles-dark", "folder-styles-light"].includes(name)
      )
        el.classList.remove(name);
  }
  sync() {
    if (this.dead) return;
    const views = new Set(),
      docs = new Set();
    this.app.workspace.iterateAllLeaves((leaf) => {
      const v = leaf.view;
      if (!(v instanceof MarkdownView)) return;
      const el = v.containerEl,
        doc = el.ownerDocument;
      views.add(el);
      docs.add(doc);
      const wanted = new Set();
      this.rules.forEach((r, i) => {
        if (
          !matches(v.file?.path, r) ||
          !this.files.includes(r.file) ||
          this.global(r.file)
        )
          return;
        wanted.add(key(i));
      });
      if (wanted.size)
        wanted.add(
          doc.body.classList.contains("theme-dark")
            ? "folder-styles-dark"
            : "folder-styles-light",
        );
      for (const c of [...el.classList])
        if (
          (/^obsidian-folder-css-\d+$/.test(c) ||
            ["folder-styles-dark", "folder-styles-light"].includes(c)) &&
          !wanted.has(c)
        )
          el.classList.remove(c);
      for (const c of wanted)
        if (!el.classList.contains(c)) el.classList.add(c);
    });
    for (const el of this.views) if (!views.has(el)) this.clean(el);
    this.views = views;
    for (const [doc, node] of this.styles)
      if (!docs.has(doc) || !this.css) {
        node.remove();
        this.styles.delete(doc);
      }
    if (this.css)
      for (const doc of docs) {
        let node = this.styles.get(doc);
        if (!node) {
          node = doc.createElement("style");
          node.dataset.folderStyles = "";
          doc.head.appendChild(node);
          this.styles.set(doc, node);
        }
        if (node.textContent !== this.css) node.textContent = this.css;
      }
  }
  onunload() {
    this.dead = true;
    clearTimeout(this.timer);
    for (const el of this.views) this.clean(el);
    for (const node of this.styles.values()) node.remove();
  }
};
