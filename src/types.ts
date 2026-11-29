export type ThemeMode = "light" | "dark" | "system";

export type EditorWidth = "narrow" | "medium" | "wide" | "full";

export interface AppSettings {
  theme: ThemeMode;
  /** body font for the editor — id from BODY_FONTS in lib/fonts.ts */
  font: string;
  /** how wide the editor's text column is */
  editorWidth: EditorWidth;
  /** body text size in px (applies to .editor-prose) */
  fontSize: number;
}

export interface BridgeApi {
  openFileDialog: () => Promise<{ path: string; content: string } | null>;
  saveAsDialog: (suggestedName?: string) => Promise<string | null>;
  /** Pick a fresh untitled-N.md path inside ~/Documents/prettymd/ (does not write) */
  newFilePath: () => Promise<string>;
  readFile: (path: string) => Promise<{ path: string; content: string }>;
  writeFile: (path: string, content: string) => Promise<boolean>;
  fileExists: (path: string) => Promise<boolean>;
  revealFile: (path: string) => Promise<void>;
  resolveRelativePath: (
    parentPath: string | null,
    reference: string
  ) => Promise<string>;
  readMarkdownEmbed: (
    parentPath: string | null,
    source: string
  ) => Promise<{ path: string; content: string }>;
  readAssetDataUrl: (
    parentPath: string | null,
    source: string
  ) => Promise<string | null>;
  pickMarkdownEmbed: (parentPath: string | null) => Promise<string | null>;
  pickImage: (parentPath: string | null) => Promise<string | null>;
  recentList: () => Promise<string[]>;
  recentRemove: (p: string) => Promise<string[]>;
  recentClear: () => Promise<string[]>;
  snapshot: (path: string, content: string) => Promise<string | null>;
  historyList: (
    path: string
  ) => Promise<Array<{ path: string; name: string; mtime: number; size: number }>>;
  historyRead: (snapPath: string) => Promise<string>;
  getSettings: () => Promise<AppSettings>;
  setSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  rendererReady: () => void;
  pathForFile: (file: File) => string | null;
  on: (channel: string, listener: (...args: any[]) => void) => () => void;
  platform: NodeJS.Platform;
}

declare global {
  interface Window {
    api?: BridgeApi;
  }
}

export {};
