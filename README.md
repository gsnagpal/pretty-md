# Pretty MD

A free Markdown editor for the browser and macOS. Write in a visual editor, edit the source directly, or work with both views side by side.

**[Try Pretty MD in your browser](https://gsnagpal.github.io/pretty-md/)** · **[Download for macOS](https://github.com/gsnagpal/pretty-md/releases/tag/v0.1.0)**

Choose **Try a sample** to explore the editor right away. The Mac preview requires Apple Silicon and macOS 13 or later.

[![Pretty MD showing a travel note in split view, with formatted text on the left and Markdown source on the right](docs/media/pretty-md-cover.png)](docs/media/pretty-md-split.png)

I built Pretty MD for my own writing workflow. I wanted a single place to read Markdown, make visual edits, and switch to the source when I needed it.

## What you can do

- **Edit in three views.** Switch between visual, source, and split view. Edits stay in sync in split view.
- **Format as you type.** Type Markdown shortcuts or press `/` in the visual editor to insert headings, checklists, tables, and code blocks.
- **Navigate longer documents.** Jump between headings in the outline, keep multiple files in tabs, and use find and replace.
- **Pick your reading setup.** Choose light or dark mode and adjust the font, text size, and editor width.

Open or drop a Markdown file to edit it in your browser. The editor processes your document on your device. Choose **Keep drafts in this browser** on the home screen or in the editor settings to reopen your work after a reload. Drafts stay in that browser on that device. You can delete a draft or turn off and clear all drafts from the same panel. Use **Download Markdown** to keep a separate copy. Images linked in a document can load from their original hosts.

On macOS, open recent files from the home screen, embed local Markdown or images, and restore earlier versions from **Version History**. Pretty MD autosaves changed documents with a file path every five minutes. Press `Cmd+S` to save immediately. The [release notes](https://github.com/gsnagpal/pretty-md/releases/tag/v0.1.0) include installation and signing details.

Windows users can use the browser editor. If you’d like a Windows installer, let me know in [GitHub Issues](https://github.com/gsnagpal/pretty-md/issues).

## Watch it in action

Press `Cmd/Ctrl+Shift+M` to switch views and `Cmd/Ctrl+/` to open the in-app cheatsheet.

<details>
<summary>Editing walkthrough · 22 seconds</summary>

![Open the sample, switch editor views, edit a checklist, use the outline, and insert a table in dark mode](docs/media/pretty-md-demo.gif)

</details>

<details>
<summary>Keyboard shortcuts and outline navigation · 35 seconds</summary>

![Type Markdown shortcuts for headings, bold text, and checklists, then jump to a heading and review keyboard shortcuts](docs/media/pretty-md-keyboard.gif)

</details>

<details>
<summary>More screenshots</summary>

| Dark mode and slash commands | Keyboard cheatsheet |
| --- | --- |
| [![Dark mode with the slash command picker filtered to Table](docs/media/pretty-md-dark-commands.png)](docs/media/pretty-md-dark-commands.png) | [![The built-in keyboard and Markdown cheatsheet](docs/media/pretty-md-shortcuts.png)](docs/media/pretty-md-shortcuts.png) |

| Document outline | Recent files on macOS |
| --- | --- |
| [![A document with nested headings and its populated outline](docs/media/pretty-md-outline.png)](docs/media/pretty-md-outline.png) | [![The Mac home screen with three recently opened sample files](docs/media/pretty-md-recent-files.png)](docs/media/pretty-md-recent-files.png) |

[Welcome screen](docs/media/pretty-md-welcome.png)

</details>

## How it’s built

React and TypeScript power a shared interface for the browser and Electron. TipTap handles rich-text editing, CodeMirror handles Markdown source, and both views work from the same [document state](src/App.tsx). An isolated [Electron preload bridge](electron/preload.js) handles desktop file operations. The browser uses standard file inputs and downloads.

[Playwright tests](tests/browser.spec.ts) cover the sample, editing, import, download, and keyboard commands. The [GitHub Actions workflow](.github/workflows/pages.yml) runs them against a production build before deploying the browser editor.

## Run from source

Install [Node.js 24](https://nodejs.org/en/download), then run:

```sh
npm ci
npm run dev:web
```

For the desktop app, use `npm run dev`. The [contribution guide](CONTRIBUTING.md) maps the source files and explains how to run tests and build the Mac installer.

## License

Pretty MD is [source-available](LICENSE). You can use it at home or at work, modify it, and share it for free. Redistributing Pretty MD, hosting it publicly, or reusing its code in published work requires credit to Gagan Nagpal. Selling copies or charging for access to the app is prohibited. You can edit and publish your own documents freely. Bundled fonts and libraries retain their own licenses.
