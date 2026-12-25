# Folder CSS Binder

**Give every folder its own reading experience.** [简体中文](README.md) · [Example CSS](examples/fresh-reading.css) · [Changelog](CHANGELOG.md)

Bind CSS snippets to folders in an Obsidian vault. Each Markdown pane gets the styles for its folder, without editing note frontmatter.

## Motivation

Clear headings, comfortable spacing and distinct quotations can make long articles easier to read. A compact layout that works for code samples can feel crowded in a collection of essays. Adjusting one global stylesheet for every type of note quickly becomes repetitive.

Many writers already put considerable care into their typography. One workflow is to save articles with Obsidian Web Clipper, annotate them while reading, and ask AI to write CSS inspired by the original layout. Group each series in its own folder and reuse one stylesheet for the series. A new collection can have a different look without changing earlier ones.

Folder CSS Binder manages these bindings. Clipping, annotation and CSS generation are optional steps handled separately.

## Use cases

- **Reading collections** can keep a different palette and line length for each series.
- **Technical notes** can emphasize code blocks and tables.
- **Journals** can use warmer colors and wider line spacing.
- **FAQs and language study** can distinguish questions from answers or definitions from examples.

## Features

Reuse snippets across folders or stack several on one folder. Edit, disable or remove each binding independently. Include subfolders if desired. Bindings follow folder renames and moves inside Obsidian while the plugin is running. Reading and editing panes are styled individually. The settings page flags missing files and globally enabled snippets.

![Illustration of folder rules and a styled heading](docs/preview.svg)

## Install and try it

1. Download `folder-css-binder.zip` from the latest release under **Releases**. Extract it into your vault’s `.obsidian/plugins/`. Use your custom configuration directory if applicable.
2. Verify that `folder-css-binder/main.js` and `folder-css-binder/manifest.json` sit directly under the plugins directory. Reload Obsidian and enable **Folder CSS Binder** under Community plugins after reviewing the code.
3. Copy [fresh-reading.css](examples/fresh-reading.css) into `.obsidian/snippets/`. Keep it **off** under Appearance → CSS snippets so it stays local.
4. Open Settings → Folder CSS Binder. The settings UI is in Chinese. Click **刷新** (Refresh), then **添加绑定** (Add binding). Pick a folder and a stylesheet. **包含子文件夹** includes subfolders. Click **保存** (Save).
5. Open a note with a level-two heading in Reading view. Look for a teal heading with a thin underline. Removing a binding leaves both the stylesheet and the note intact.

**Upgrading from 2.0.0** — The old ID conflicts with another community plugin. Only if the old manifest identifies this project as Folder Styles 2.0.0, disable that copy and copy your own data.json to the new folder. Leave other plugins’ data untouched.

## Compatibility and limits

Requires Obsidian desktop 1.5.0 or later and a renderer with native CSS `@scope` support. Rules apply to Markdown panes. Use `:scope` for the pane root. Reading and editing views have different markup. Ordinary CSS cascade rules apply, with later bindings winning ties. App-wide themes may require adaptation.

Style rules, media queries, supports and container queries are supported. Global directives such as imports, font faces and keyframe definitions are skipped. Check your rules after offline moves, external renames or stylesheet renames.

Independent, AI-assisted community project. No account, payment, telemetry or network service is required. The plugin reads configuration and snippets inside the vault. CSS can load external resources, so only use trusted snippets. See [Privacy](PRIVACY.md), [Project notes](DISCLAIMER.md) and the [MIT License](LICENSE).
