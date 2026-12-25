// Run with node --test tests/bindings.test.cjs. No live vault is used.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const code = fs.readFileSync(require.resolve("../main.js"), "utf8");
class TFolder {}
class Plugin {
  loadData() {
    return this.data;
  }
  saveData(data) {
    this.data = data;
  }
  addCommand() {}
  registerEvent() {}
  addSettingTab() {}
}
const api = {
  Plugin,
  TFolder,
  MarkdownView: class {},
  PluginSettingTab: class {},
  Modal: class {},
};
const context = {
  module: {},
  require: (name) => {
    assert.equal(name, "obsidian");
    return api;
  },
  clearTimeout,
};
vm.runInNewContext(code + "\nthis.match=matches;", context);
const rule = {
  folder: "Articles",
  file: "fresh-reading.css",
  enabled: true,
  deep: true,
};
test("match direct children, descendants, disabled rules and folder boundaries", () => {
  const match = context.match;
  assert.ok(match("Articles/a.md", rule));
  assert.ok(match("Articles/Series/a.md", rule));
  assert.ok(!match("Articles 2/a.md", rule));
  assert.ok(!match("Articles/a.md", { ...rule, enabled: false }));
  assert.ok(!match("Articles/Series/a.md", { ...rule, deep: false }));
  assert.ok(match("root.md", { ...rule, folder: "/", deep: false }));
  assert.ok(!match("Articles/a.md", { ...rule, folder: "/", deep: false }));
  assert.ok(match("Articles/a.md", { ...rule, folder: "/" }));
});
test("empty first run, global snippets, parent move, persistence and removal", async () => {
  const callbacks = {};
  const on = (name, fn) => (callbacks[name] = fn);
  const plugin = new context.module.exports();
  plugin.app = {
    workspace: { on, iterateAllLeaves() {}, onLayoutReady() {} },
    vault: {
      on,
      configDir: ".obsidian",
      adapter: {
        exists: async () => true,
        list: async () => ({
          files: ["snippets/fresh-reading.css", "snippets/other.txt"],
        }),
        read: async () =>
          JSON.stringify({ enabledCssSnippets: ["fresh-reading"] }),
      },
    },
  };
  await plugin.onload();
  assert.equal(plugin.rules.length, 0);
  assert.equal(plugin.files.length, 1);
  assert.ok(plugin.global(rule.file));
  plugin.rules.push({ ...rule, folder: "Articles/Series" });
  callbacks.rename(
    Object.assign(new TFolder(), { path: "Reading" }),
    "Articles",
  );
  await plugin.queue;
  assert.equal(plugin.data.rules[0].folder, "Reading/Series");
  plugin.rules = [];
  await plugin.persist();
  assert.equal(plugin.data.rules.length, 0);
  plugin.onunload();
});
