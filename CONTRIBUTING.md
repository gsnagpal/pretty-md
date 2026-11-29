# Contributing to Pretty MD

Bug reports, documentation fixes and pull requests are welcome. For a bug report, include the app version, browser or macOS version, what you expected, and the steps to reproduce it. If the issue depends on a Markdown file, include a small example with sample content.

## Project structure

| Location | What lives there |
| --- | --- |
| `src/App.tsx` | Tabs, document state, file actions and view switching |
| `src/components/Editor.tsx` | TipTap visual editor and find and replace |
| `src/components/SourceEditor.tsx` | CodeMirror Markdown source editor |
| `src/lib/markdownExtensions.tsx` | Markdown parsing, disclosures, embeds and local images |
| `src/lib/slashCommands.tsx` | Visual editor slash commands |
| `src/lib/platform.ts` | Desktop bridge detection, browser downloads and settings |
| `electron/` | Electron main process, application menu and preload bridge |
| `public/favicon.svg` | Editable Pretty MD icon, also used as the browser favicon |
| `build/icon.icns` | macOS icon generated from the SVG |
| `tests/` | Browser smoke tests |
| `.github/workflows/pages.yml` | Build checks and GitHub Pages deployment |

To add a slash command, add an item in `src/lib/slashCommands.tsx` and try it with the keyboard and mouse. Features that use filesystem paths belong behind the Electron bridge. Browser features should continue to work when the shared renderer opens in a normal browser.

## Verification

```sh
npm ci
npm run build
npx playwright install chromium
npm test
```

The tests serve `dist/` under `/pretty-md/` to catch broken asset links on GitHub Pages. They cover the sample, visual/source editing, local file import, download, slash commands, and retained preferences.

For Electron changes, run `npm run dev` and check **File → Open in New Tab**, save a temporary Markdown file, switch between visual and source views, and check **View → Version History**. After packaging, mount the DMG and repeat the key steps using the bundled app.

The desktop app reserves a filename under `~/Documents/prettymd/` for a new tab. Saving an existing or new file writes a snapshot to a `.prettymd-history/` directory next to the document. Use a temporary folder for test documents.

## GitHub Pages

Set the repository’s **Settings → Pages → Source** to **GitHub Actions**. The included workflow builds and tests pull requests and pushes to `main`, then publishes the tested `dist/` output from `main`. Add the URL that GitHub reports to the repository’s **About** section. [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

`npm run package:mac` builds an ad-hoc-signed Apple Silicon preview. A Developer ID distribution build can use `npm run build` followed by `npx electron-builder --mac --arm64 --publish never` with signing and notarization credentials configured in the build environment. [Electron Builder macOS documentation](https://www.electron.build/v26/docs/mac/)
