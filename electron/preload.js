const { contextBridge, ipcRenderer, webUtils } = require("electron");

const api = {
  openFileDialog: () => ipcRenderer.invoke("dialog:open"),
  saveAsDialog: (suggestedName) =>
    ipcRenderer.invoke("dialog:save-as", suggestedName),
  newFilePath: () => ipcRenderer.invoke("file:new-path"),

  readFile: (path) => ipcRenderer.invoke("file:read", path),
  writeFile: (path, content) =>
    ipcRenderer.invoke("file:write", path, content),
  fileExists: (path) => ipcRenderer.invoke("file:exists", path),
  revealFile: (path) => ipcRenderer.invoke("file:reveal", path),
  resolveRelativePath: (parentPath, reference) =>
    ipcRenderer.invoke("file:resolve-relative", parentPath, reference),
  readMarkdownEmbed: (parentPath, source) =>
    ipcRenderer.invoke("file:read-markdown-embed", parentPath, source),
  readAssetDataUrl: (parentPath, source) =>
    ipcRenderer.invoke("file:read-asset-data-url", parentPath, source),
  pickMarkdownEmbed: (parentPath) =>
    ipcRenderer.invoke("dialog:pick-markdown-embed", parentPath),
  pickImage: (parentPath) =>
    ipcRenderer.invoke("dialog:pick-image", parentPath),

  recentList: () => ipcRenderer.invoke("recent:list"),
  recentRemove: (p) => ipcRenderer.invoke("recent:remove", p),
  recentClear: () => ipcRenderer.invoke("recent:clear"),

  snapshot: (filePath, content) =>
    ipcRenderer.invoke("history:snapshot", filePath, content),
  historyList: (filePath) => ipcRenderer.invoke("history:list", filePath),
  historyRead: (snapPath) => ipcRenderer.invoke("history:read", snapPath),

  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (patch) => ipcRenderer.invoke("settings:set", patch),

  // For drag/drop: get absolute path from a dropped File object
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file && file.path ? file.path : null;
    }
  },

  rendererReady: () => ipcRenderer.send("renderer:ready"),

  on: (channel, listener) => {
    const allowed = new Set([
      "menu:new",
      "menu:open",
      "menu:save",
      "menu:save-as",
      "menu:close-file",
      "menu:toggle-theme",
      "menu:history",
      "menu:cheatsheet",
      "file:open-request",
    ]);
    if (!allowed.has(channel)) return () => {};
    const sub = (_e, ...args) => listener(...args);
    ipcRenderer.on(channel, sub);
    return () => ipcRenderer.removeListener(channel, sub);
  },

  platform: process.platform,
};

contextBridge.exposeInMainWorld("api", api);
