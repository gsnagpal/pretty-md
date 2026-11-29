# Pretty MD

Pretty MD is a free Markdown editor for the browser and macOS. Read and edit a document visually, work directly in its Markdown source, or keep the two views side by side.

I built Pretty MD for my own writing workflow. I wanted one place to read Markdown, edit it visually, and switch to the source whenever I needed it.

![Pretty MD showing a travel note in split view, with the visual document on the left and its Markdown source on the right](docs/media/pretty-md-split.png)

## Try it

- **Browser** · Open the demo from the repository’s **About** section and choose **Try a sample**. You can also open or drop a Markdown file. Use **Download Markdown** to keep a copy of your edits.
- **macOS** · For Apple Silicon Macs running macOS 13 or later, get the disk image from [GitHub Releases](../../releases). Mount the DMG and drag **Pretty MD** into **Applications**. The preview build uses ad-hoc signing and macOS may flag it because it has no Apple notarization ticket.
- **Windows** · Use the browser editor today. If there’s enough interest, I’ll prepare a Windows installer. Share feedback in [GitHub Issues](../../issues).

## See it in action

| Dark mode and slash commands | Keyboard cheatsheet |
| --- | --- |
| [![Pretty MD in dark mode with the slash command picker filtered to Table](docs/media/pretty-md-dark-commands.png)](docs/media/pretty-md-dark-commands.png) | [![Pretty MD showing its built-in keyboard and Markdown shortcuts](docs/media/pretty-md-shortcuts.png)](docs/media/pretty-md-shortcuts.png) |

| Document outline | Recent files on macOS |
| --- | --- |
| [![A populated outline with nested headings beside the editor](docs/media/pretty-md-outline.png)](docs/media/pretty-md-outline.png) | [![The Mac home screen showing three recently opened example Markdown files](docs/media/pretty-md-recent-files.png)](docs/media/pretty-md-recent-files.png) |

Press `/` for commands, `Cmd/Ctrl+Shift+M` to switch views, or `Cmd/Ctrl+/` to open the cheatsheet.

<details>
<summary>Watch the 22-second editing walkthrough</summary>

![Walkthrough of opening the sample, switching views, editing a checklist, using the outline, inserting a table in dark mode, and opening the keyboard cheatsheet](docs/media/pretty-md-demo.gif)

</details>

<details>
<summary>Watch the keyboard and outline walkthrough</summary>

![Typing Markdown shortcuts for a heading, bold text, and a checklist, then jumping between headings and reviewing the keyboard shortcuts](docs/media/pretty-md-keyboard.gif)

</details>

[See the welcome screen](docs/media/pretty-md-welcome.png)

## Features

- **Visual, source and split editing** with live updates between the two panes.
- **Slash commands** for headings, lists, tables, code blocks, images and more. Press `/` while writing in the visual editor.
- **Working with longer documents** using tabs, a heading outline, find and replace, and word and character counts.
- **Custom typography** with light, dark and system themes, multiple fonts and adjustable text width.
- **Desktop file tools** including recent files on the home screen, local images, Markdown embeds, and version history. On macOS, Pretty MD autosaves changed documents with a file path every five minutes. Press `Cmd+S` to save immediately.

The browser editor processes documents locally and keeps open tabs in memory. It stores preferences in your browser. Fonts ship with the app. Images in a document that point to HTTPS URLs can load from their hosts.

## Run locally

Install [Node.js 24](https://nodejs.org/en/download), then run these commands from the repository root.

```sh
npm ci
npm run dev:web
```

Open the local URL printed by Vite. To run the Electron app during development, use `npm run dev`.

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Check the TypeScript source |
| `npm run build` | Build the static web editor into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run browser tests against the production build |
| `npm run package:mac` | Build the Apple Silicon `.app` and DMG under `release/` on macOS |

## Contribute

The UI uses React and TypeScript. TipTap powers the visual editor, CodeMirror powers the source editor, and Electron adds desktop integration. See [CONTRIBUTING.md](CONTRIBUTING.md) for where to make changes and how to test them.

Pretty MD is [source-available](LICENSE). You can use it at home or at work, modify it, and share it for free. Redistributing, publicly hosting, or reusing the code in published work requires credit to Gagan Nagpal. Selling copies or charging for access to the app is prohibited. You can edit and publish your own documents freely. Bundled fonts and libraries retain their own licenses.
