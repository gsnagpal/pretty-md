const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const { pathToFileURL } = require("node:url");

const isDev = !app.isPackaged && process.env.NODE_ENV === "development";
const rendererEntry = path.join(__dirname, "..", "dist", "index.html");
const rendererURL = isDev ? "http://localhost:5173/" : pathToFileURL(rendererEntry).href;

function serialize(operation) {
  let tail = Promise.resolve();
  return (...args) => {
    const result = tail.then(() => operation(...args));
    tail = result.catch(() => {});
    return result;
  };
}

const userDataDir = () => app.getPath("userData");
const settingsPath = () => path.join(userDataDir(), "settings.json");
const recentPath = () => path.join(userDataDir(), "recent.json");
const prettyMdDir = () => path.join(app.getPath("documents"), "prettymd");

async function ensurePrettyMdDir() {
  await fsp.mkdir(prettyMdDir(), { recursive: true });
  return prettyMdDir();
}

const reservedUntitledPaths = new Set();

const pickUntitledPath = serialize(async () => {
  const dir = await ensurePrettyMdDir();
  // Try untitled.md, then untitled-2.md, untitled-3.md, …
  for (let i = 1; i < 9999; i++) {
    const name = i === 1 ? "untitled.md" : `untitled-${i}.md`;
    const p = path.join(dir, name);
    if (reservedUntitledPaths.has(p)) continue;
    try {
      await fsp.access(p);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      reservedUntitledPaths.add(p);
      return p;
    }
  }
  return path.join(dir, `untitled-${randomUUID()}.md`);
});

let mainWindow = null;
let rendererReady = false;
const pendingFilesToOpen = new Set();

function isMarkdownPath(filePath) {
  return /\.(md|markdown|mdx|mdown|mkd)$/i.test(filePath);
}

function cleanLocalReference(reference) {
  let value = String(reference || "").trim();
  if (value.startsWith("<") && value.endsWith(">")) value = value.slice(1, -1);
  value = value.split("|")[0].trim();
  try {
    value = decodeURIComponent(value);
  } catch {}
  return value;
}

function resolveRelativePath(parentPath, reference) {
  const cleaned = cleanLocalReference(reference);
  const withoutAnchor = cleaned.split("#")[0].split("?")[0];
  if (!withoutAnchor) return parentPath || "";
  if (path.isAbsolute(withoutAnchor)) return path.normalize(withoutAnchor);
  const base = parentPath ? path.dirname(parentPath) : prettyMdDir();
  return path.resolve(base, withoutAnchor);
}

async function resolveMarkdownPath(parentPath, source) {
  let resolved = resolveRelativePath(parentPath, source);
  if (!path.extname(resolved)) {
    const withExtension = `${resolved}.md`;
    try {
      await fsp.access(withExtension);
      resolved = withExtension;
    } catch {}
  }
  return resolved;
}

function requestedHeading(source) {
  const cleaned = cleanLocalReference(source);
  const hash = cleaned.indexOf("#");
  return hash === -1 ? null : cleaned.slice(hash + 1).trim();
}

function extractHeadingSection(content, heading) {
  if (!heading) return content;
  const wanted = heading
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  const lines = content.split("\n");
  let start = -1;
  let level = 7;
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(lines[index]);
    if (!match) continue;
    const slug = match[2]
      .toLowerCase()
      .replace(/[`*_~]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "");
    if (slug === wanted || match[2].trim().toLowerCase() === heading.toLowerCase()) {
      start = index;
      level = match[1].length;
      break;
    }
  }
  if (start === -1) return content;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const match = /^(#{1,6})\s+/.exec(lines[index]);
    if (match && match[1].length <= level) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

async function expandNestedEmbeds(content, filePath, visited, depth) {
  if (depth >= 10) return content;
  const pattern = /^[ \t]*(?:!\[\[([^\]\n]+)\]\]|\{\{(?:embed|include):\s*([^}\n]+?)\s*\}\})[ \t]*$/gim;
  const matches = [...content.matchAll(pattern)];
  if (matches.length === 0) return content;

  let output = "";
  let cursor = 0;
  for (const match of matches) {
    output += content.slice(cursor, match.index);
    const source = (match[1] || match[2] || "").trim();
    try {
      const nestedPath = await resolveMarkdownPath(filePath, source);
      if (visited.has(nestedPath)) {
        output += `> Circular embed skipped: \`${source}\``;
      } else {
        if (!isMarkdownPath(nestedPath)) throw new Error("Expected a Markdown file.");
        const raw = await fsp.readFile(nestedPath, "utf8");
        const section = extractHeadingSection(raw, requestedHeading(source));
        const nextVisited = new Set(visited);
        nextVisited.add(nestedPath);
        output += await expandNestedEmbeds(
          section,
          nestedPath,
          nextVisited,
          depth + 1
        );
      }
    } catch (error) {
      output += `> Could not embed \`${source}\`: ${error.message}`;
    }
    cursor = (match.index || 0) + match[0].length;
  }
  return output + content.slice(cursor);
}

function relativeReference(parentPath, selectedPath) {
  if (!parentPath) return selectedPath;
  const relative = path.relative(path.dirname(parentPath), selectedPath);
  return relative.split(path.sep).join("/");
}

const MIME_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".bmp": "image/bmp",
};

function filePathFromArgv(argv) {
  for (const arg of argv) {
    if (!arg || arg.startsWith("-")) continue;
    if (isMarkdownPath(arg) && fs.existsSync(arg)) return path.resolve(arg);
  }
  return null;
}

function sendFileOpenRequest(filePath) {
  if (!filePath) return;
  if (mainWindow && rendererReady) {
    mainWindow.webContents.send("file:open-request", filePath);
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  } else {
    pendingFilesToOpen.add(filePath);
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    sendFileOpenRequest(filePathFromArgv(argv));
  });
}

async function readJSON(file, fallback) {
  try {
    const txt = await fsp.readFile(file, "utf8");
    return JSON.parse(txt);
  } catch {
    return fallback;
  }
}

async function writeJSON(file, data) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await atomicWrite(file, JSON.stringify(data, null, 2), { mode: 0o600 });
}

async function getSettings() {
  const raw = await readJSON(settingsPath(), {});
  // Merge defaults so renderer always sees a fully populated object
  return {
    theme: "system",
    font: "inter",
    editorWidth: "medium",
    fontSize: 17,
    ...raw,
  };
}

const setSettings = serialize(async (patch) => {
  const cur = await getSettings();
  const next = { ...cur, ...patch };
  await writeJSON(settingsPath(), next);
  return next;
});

async function getRecent() {
  return readJSON(recentPath(), []);
}

const updateRecent = serialize(async (update) => {
  const next = update(await getRecent());
  await writeJSON(recentPath(), next);
  return next;
});

async function addRecent(filePath) {
  try {
    await updateRecent((list) => [filePath, ...list.filter((item) => item !== filePath)].slice(0, 12));
    app.addRecentDocument?.(filePath);
  } catch (error) {
    console.error("Could not update recent files", error);
  }
}

function removeRecent(filePath) {
  return updateRecent((list) => list.filter((item) => item !== filePath));
}

function historyDirFor(filePath) {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  return path.join(dir, ".prettymd-history", base);
}

async function snapshotFile(filePath, content) {
  if (!filePath) return null;
  const dir = historyDirFor(filePath);
  await fsp.mkdir(dir, { recursive: true });
  const ts = new Date();
  const stamp =
    ts.getFullYear().toString() +
    "-" +
    String(ts.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(ts.getDate()).padStart(2, "0") +
    "T" +
    String(ts.getHours()).padStart(2, "0") +
    "-" +
    String(ts.getMinutes()).padStart(2, "0") +
    "-" +
    String(ts.getSeconds()).padStart(2, "0") +
    "-" +
    String(ts.getMilliseconds()).padStart(3, "0");
  const snapPath = path.join(dir, `${stamp}.md`);
  await fsp.writeFile(snapPath, content, "utf8");
  await pruneHistory(dir, 50);
  return snapPath;
}

async function pruneHistory(dir, keep) {
  try {
    const entries = await fsp.readdir(dir);
    const files = entries
      .filter((f) => f.endsWith(".md"))
      .map((f) => ({ f, p: path.join(dir, f) }));
    if (files.length <= keep) return;
    const stats = await Promise.all(
      files.map(async (x) => ({ ...x, m: (await fsp.stat(x.p)).mtimeMs }))
    );
    stats.sort((a, b) => b.m - a.m);
    const toDelete = stats.slice(keep);
    await Promise.all(toDelete.map((x) => fsp.unlink(x.p).catch(() => {})));
  } catch {}
}

async function listHistory(filePath) {
  if (!filePath) return [];
  const dir = historyDirFor(filePath);
  try {
    const entries = await fsp.readdir(dir);
    const items = await Promise.all(
      entries
        .filter((f) => f.endsWith(".md"))
        .map(async (f) => {
          const p = path.join(dir, f);
          const st = await fsp.stat(p);
          return {
            path: p,
            name: f,
            mtime: st.mtimeMs,
            size: st.size,
          };
        })
    );
    items.sort((a, b) => b.mtime - a.mtime);
    return items;
  } catch {
    return [];
  }
}

async function readHistorySnapshot(snapPath) {
  return fsp.readFile(snapPath, "utf8");
}

async function atomicWrite(filePath, content, options = {}) {
  const tempPath = path.join(path.dirname(filePath), `.prettymd-${randomUUID()}.tmp`);
  try {
    await fsp.writeFile(tempPath, content, { encoding: "utf8", flag: "wx", ...options });
    await fsp.rename(tempPath, filePath);
  } finally {
    await fsp.rm(tempPath, { force: true });
  }
}

const writeDocument = serialize(async (filePath, content) => {
  const existingFile = await fsp.stat(filePath).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  await atomicWrite(filePath, content, { mode: existingFile?.mode ?? 0o666 });
  await addRecent(filePath);
});

function fromRenderer(event) {
  return event.sender === mainWindow?.webContents &&
    event.senderFrame === event.sender.mainFrame &&
    event.senderFrame?.url === rendererURL;
}

function handle(channel, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!fromRenderer(event)) throw new Error("Unexpected renderer.");
    return handler(event, ...args);
  });
}

ipcMain.on("renderer:ready", (event) => {
  if (!fromRenderer(event)) return;
  rendererReady = true;
  const files = [...pendingFilesToOpen];
  pendingFilesToOpen.clear();
  files.forEach(sendFileOpenRequest);
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 720,
    minHeight: 500,
    show: false,
    backgroundColor: "#0b0b0c",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    autoHideMenuBar: process.platform !== "darwin",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.session.setPermissionRequestHandler((_contents, _permission, respond) => {
    respond(false);
  });
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(?:https?:|mailto:)/i.test(url)) {
      shell.openExternal(url).catch(console.error);
    }
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: "warning",
      message: "Discard unsaved changes?",
      buttons: ["Keep editing", "Discard changes"],
      defaultId: 0,
      cancelId: 0,
    });
    if (choice === 1) event.preventDefault();
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  if (isDev) mainWindow.loadURL(rendererURL);
  else mainWindow.loadFile(rendererEntry);

  mainWindow.on("closed", () => {
    rendererReady = false;
    mainWindow = null;
  });
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "New Tab",
          accelerator: "CmdOrCtrl+N",
          click: () => mainWindow?.webContents.send("menu:new"),
        },
        {
          label: "Open in New Tab...",
          accelerator: "CmdOrCtrl+O",
          click: () => mainWindow?.webContents.send("menu:open"),
        },
        { type: "separator" },
        {
          label: "Save",
          accelerator: "CmdOrCtrl+S",
          click: () => mainWindow?.webContents.send("menu:save"),
        },
        {
          label: "Save As...",
          accelerator: "CmdOrCtrl+Shift+S",
          click: () => mainWindow?.webContents.send("menu:save-as"),
        },
        { type: "separator" },
        {
          label: "Close Tab",
          accelerator: "CmdOrCtrl+W",
          click: () => mainWindow?.webContents.send("menu:close-file"),
        },
        ...(isMac ? [] : [{ role: "quit" }]),
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        {
          label: "Toggle Theme",
          accelerator: "CmdOrCtrl+Shift+T",
          click: () => mainWindow?.webContents.send("menu:toggle-theme"),
        },
        {
          label: "Version History",
          accelerator: "CmdOrCtrl+Shift+H",
          click: () => mainWindow?.webContents.send("menu:history"),
        },
        {
          label: "Cheatsheet",
          accelerator: "CmdOrCtrl+/",
          click: () => mainWindow?.webContents.send("menu:cheatsheet"),
        },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(isDev ? [{ role: "toggleDevTools" }] : []),
      ],
    },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// File-association: macOS
app.on("open-file", (event, filePath) => {
  event.preventDefault();
  if (isMarkdownPath(filePath)) sendFileOpenRequest(filePath);
});

// Windows/Linux: file passed via argv
sendFileOpenRequest(filePathFromArgv(process.argv));

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// IPC
handle("dialog:open", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile"],
    filters: [
      { name: "Markdown", extensions: ["md", "markdown", "mdx", "txt"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const filePath = res.filePaths[0];
  const content = await fsp.readFile(filePath, "utf8");
  await addRecent(filePath);
  return { path: filePath, content };
});

handle("dialog:save-as", async (_e, suggestedName) => {
  await ensurePrettyMdDir();
  const defaultPath = path.join(prettyMdDir(), suggestedName || "untitled.md");
  const res = await dialog.showSaveDialog(mainWindow, {
    defaultPath,
    filters: [{ name: "Markdown", extensions: ["md"] }],
  });
  if (res.canceled || !res.filePath) return null;
  return res.filePath;
});

handle("dialog:pick-markdown-embed", async (_e, parentPath) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    defaultPath: parentPath ? path.dirname(parentPath) : prettyMdDir(),
    properties: ["openFile"],
    filters: [
      { name: "Markdown", extensions: ["md", "markdown", "mdx", "mdown", "mkd"] },
    ],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  return relativeReference(parentPath, res.filePaths[0]);
});

handle("dialog:pick-image", async (_e, parentPath) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    defaultPath: parentPath ? path.dirname(parentPath) : prettyMdDir(),
    properties: ["openFile"],
    filters: [
      { name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp"] },
    ],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  return relativeReference(parentPath, res.filePaths[0]);
});

handle("file:new-path", async () => pickUntitledPath());

handle("file:read", async (_e, filePath) => {
  const content = await fsp.readFile(filePath, "utf8");
  await addRecent(filePath);
  return { path: filePath, content };
});

handle("file:write", async (_e, filePath, content) => {
  await writeDocument(filePath, content);
  return true;
});

handle("file:exists", async (_e, filePath) => {
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
});

handle("file:reveal", async (_e, filePath) => {
  shell.showItemInFolder(filePath);
});

handle("file:resolve-relative", async (_e, parentPath, reference) => {
  const resolved = await resolveMarkdownPath(parentPath, reference);
  const anchor = cleanLocalReference(reference).match(/#[^#]*$/)?.[0] || "";
  return resolved + anchor;
});

handle("file:read-markdown-embed", async (_e, parentPath, source) => {
  const filePath = await resolveMarkdownPath(parentPath, source);
  if (!isMarkdownPath(filePath)) throw new Error("Expected a Markdown file.");
  const raw = await fsp.readFile(filePath, "utf8");
  const section = extractHeadingSection(raw, requestedHeading(source));
  const visited = new Set([parentPath, filePath].filter(Boolean));
  const content = await expandNestedEmbeds(section, filePath, visited, 0);
  return { path: filePath, content };
});

handle("file:read-asset-data-url", async (_e, parentPath, source) => {
  if (!source || /^(?:data:|https?:|blob:|\/\/)/i.test(source)) return null;
  const filePath = resolveRelativePath(parentPath, source);
  const mime = MIME_TYPES[path.extname(filePath).toLowerCase()];
  if (!mime) return null;
  const data = await fsp.readFile(filePath);
  return `data:${mime};base64,${data.toString("base64")}`;
});

handle("recent:list", async () => getRecent());
handle("recent:remove", async (_e, p) => removeRecent(p));
handle("recent:clear", async () => updateRecent(() => []));

handle("history:snapshot", async (_e, filePath, content) =>
  snapshotFile(filePath, content)
);
handle("history:list", async (_e, filePath) => listHistory(filePath));
handle("history:read", async (_e, snapPath) =>
  readHistorySnapshot(snapPath)
);

handle("settings:get", async () => getSettings());
handle("settings:set", async (_e, patch) => setSettings(patch));
