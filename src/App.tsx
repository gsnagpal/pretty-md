import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  HelpCircle,
  History as HistoryIcon,
  ListTree,
  Sun,
  Moon,
  Monitor,
  Plus,
  X,
  Folder,
  Save,
  Sparkles,
  Code2,
  Columns2,
  Eye,
  Download,
  FolderOpen,
} from "lucide-react";
import { Landing } from "./components/Landing";
import { BrowserDraftsPanel } from "./components/BrowserDraftsPanel";
import type { EditorHandle } from "./components/Editor";
import type { SourceEditorHandle } from "./components/SourceEditor";
import { SlashMenu } from "./components/SlashMenu";
import { HelpPanel } from "./components/HelpPanel";
import { HistoryPanel } from "./components/HistoryPanel";
import { SettingsMenu } from "./components/SettingsMenu";
import { FindReplacePanel } from "./components/FindReplacePanel";
import { useTheme } from "./lib/theme";
import { useEditorPrefs } from "./lib/prefs";
import { slashController } from "./lib/slashController";
import { desktop, downloadMarkdown, isMac } from "./lib/platform";
import { useBrowserDrafts, type BrowserDraft } from "./lib/browserDrafts";
import sampleMarkdown from "./lib/sample.md?raw";
import type { FindOptions, FindResult } from "./components/Editor";

const loadVisualEditor = () => import("./components/Editor").then(({ Editor }) => ({ default: Editor }));
const Editor = lazy(loadVisualEditor);
const [sampleHeading, sampleIntro] = sampleMarkdown.split(/\r?\n\r?\n/, 2);
const SourceEditor = lazy(() =>
  import("./components/SourceEditor").then(({ SourceEditor }) => ({ default: SourceEditor }))
);

interface OpenDoc {
  id: string;
  path: string | null; // null = browser document or unsaved scratch
  name?: string;
  /** Last opened or exported content. Recovered drafts still need an export. */
  baselineMarkdown: string | null;
  /** the current editor markdown for this tab */
  markdown: string;
  /** key changes when we want to remount the editor with new content */
  loadKey: string;
  /** Timestamp of the last successful save/load baseline for status text. */
  savedAt: number | null;
}

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";
type ViewMode = "visual" | "source" | "split";

interface OutlineItem {
  index: number;
  level: number;
  text: string;
  line: number;
}

function basename(p: string | null): string {
  if (!p) return "Untitled";
  return p.split(/[/\\]/).pop() || p;
}

function suggestNameFromContent(md: string): string {
  const firstLine = md.split("\n").find((l) => l.trim().length > 0) ?? "";
  const stripped = firstLine
    .replace(/^#+\s*/, "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .trim()
    .slice(0, 50);
  return (stripped || "untitled") + ".md";
}

function relativeSaveTime(savedAt: number | null, now: number): string {
  if (!savedAt) return "not saved yet";
  const elapsed = Math.max(0, now - savedAt);
  if (elapsed < 10_000) return "just now";
  if (elapsed < 60_000) return `${Math.floor(elapsed / 1000)}s ago`;
  if (elapsed < 60 * 60_000) return `${Math.floor(elapsed / 60_000)}m ago`;
  if (elapsed < 24 * 60 * 60_000) {
    return `${Math.floor(elapsed / (60 * 60_000))}h ago`;
  }
  return `${Math.floor(elapsed / (24 * 60 * 60_000))}d ago`;
}

function markdownOutline(md: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  let inFence = false;
  const lines = md.split("\n");
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (/^\s*```/.test(line) || /^\s*~~~/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(line);
    if (!match) continue;
    const text = match[2]
      .replace(/\\([\\`*_{}\[\]()#+\-.!|>])/g, "$1")
      .replace(/[`*_~]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim();
    if (!text) continue;
    items.push({
      index: items.length,
      level: match[1].length,
      text,
      line: lineIndex + 1,
    });
  }
  return items;
}

export default function App() {
  const { mode, cycle } = useTheme();

  useEffect(() => {
    if (desktop || !import.meta.env.PROD) return;
    // Start fetching the visual editor while the browser home screen is open.
    // React's lazy loader imports the same browser-cached module when needed.
    void loadVisualEditor().catch(() => {});
  }, []);

  const {
    enabled: keepBrowserDrafts,
    drafts: savedBrowserDrafts,
    error: browserDraftError,
    enable: enableDrafts,
    save: saveDraft,
    bind: bindDraft,
    unbind: unbindDraft,
    draftIdForTab,
    remove: removeDraft,
    disableAndClear: disableDrafts,
    isSaved: isDraftSaved,
  } = useBrowserDrafts();
  const {
    font,
    editorWidth,
    fontSize,
    setFont,
    setEditorWidth,
    setFontSize,
  } = useEditorPrefs();
  const [tabs, setTabs] = useState<OpenDoc[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [helpOpen, setHelpOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("visual");
  const [statusNow, setStatusNow] = useState(() => Date.now());
  const [isDragging, setIsDragging] = useState(false);
  const [dragDepth, setDragDepth] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const openingPathsRef = useRef(new Set<string>());
  const editorRef = useRef<EditorHandle | null>(null);
  const sourceEditorRef = useRef<SourceEditorHandle | null>(null);
  const sourceSyncTimerRef = useRef<number | null>(null);
  const activeTabIdRef = useRef<string | null>(null);
  const viewModeRef = useRef<ViewMode>("visual");
  const lastFocusedPaneRef = useRef<"visual" | "source">("visual");
  const tabCounterRef = useRef(0);
  const lastSnapshotRef = useRef<Record<string, { at: number; md: string }>>({});

  const activeDoc =
    tabs.find((tab) => tab.id === activeTabId) ?? tabs[0] ?? null;
  const activeMarkdown = activeDoc?.markdown ?? "";
  activeTabIdRef.current = activeDoc?.id ?? null;
  viewModeRef.current = viewMode;
  const outlineItems = useMemo(
    () => markdownOutline(activeMarkdown),
    [activeMarkdown]
  );

  const nextTabId = useCallback(() => {
    if (!desktop) return crypto.randomUUID();
    tabCounterRef.current += 1;
    return `tab:${Date.now()}:${tabCounterRef.current}`;
  }, []);

  useEffect(() => {
    if (tabs.length === 0) {
      if (activeTabId !== null) setActiveTabId(null);
      return;
    }
    if (!tabs.some((tab) => tab.id === activeTabId)) {
      setActiveTabId(tabs[0].id);
    }
  }, [activeTabId, tabs]);

  useEffect(() => {
    const id = window.setInterval(() => setStatusNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const addTab = useCallback((
    markdown: string,
    path: string | null,
    name?: string,
    savedAt: number | null = null,
    draft?: BrowserDraft
  ) => {
    const id = nextTabId();
    if (draft) bindDraft(id, draft);
    setTabs((current) => [
      ...current,
      { id, path, name, baselineMarkdown: draft ? null : markdown, markdown, loadKey: id, savedAt },
    ]);
    setActiveTabId(id);
    setSaveStatus("idle");
    lastSnapshotRef.current[id] = { at: Date.now(), md: markdown };
  }, [bindDraft, nextTabId]);

  const openFromPath = useCallback(async (filePath: string) => {
    if (!desktop) return;
    const alreadyOpen = tabs.find((tab) => tab.path === filePath);
    if (alreadyOpen) {
      setActiveTabId(alreadyOpen.id);
      return;
    }
    const pending = openingPathsRef.current;
    if (pending.has(filePath)) return;
    pending.add(filePath);
    try {
      const result = await desktop.readFile(filePath);
      addTab(result.content, result.path, undefined, Date.now());
    } catch (error) {
      alert(`Could not open file: ${(error as Error).message}`);
    } finally {
      pending.delete(filePath);
    }
  }, [addTab, tabs]);

  const openBrowserFile = useCallback(async (file: File) => {
    try {
      addTab(await file.text(), null, file.name);
    } catch (error) {
      alert(`Could not open file: ${(error as Error).message}`);
    }
  }, [addTab]);

  const browse = useCallback(async () => {
    if (!desktop) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const result = await desktop.openFileDialog();
      if (!result) return;
      const alreadyOpen = tabs.find((tab) => tab.path === result.path);
      if (alreadyOpen) {
        setActiveTabId(alreadyOpen.id);
      } else {
        addTab(result.content, result.path, undefined, Date.now());
      }
    } catch (error) {
      alert(`Could not open file: ${(error as Error).message}`);
    }
  }, [addTab, tabs]);

  const newFile = useCallback(async () => {
    let path = null;
    try {
      path = await desktop?.newFilePath() ?? null;
    } catch {
      // The document can still be edited and saved using Save As.
    }
    addTab("", path);
  }, [addTab]);

  const openSample = useCallback(() => {
    addTab(sampleMarkdown, null, "field-notes.md");
  }, [addTab]);

  const openBrowserDraft = (draft: BrowserDraft) => {
    const existing = tabs.find((tab) => draftIdForTab(tab.id) === draft.id);
    if (existing) setActiveTabId(existing.id);
    else addTab(draft.markdown, null, draft.name, null, draft);
    setSettingsOpen(false);
  };

  const startKeepingDrafts = () => {
    if (!enableDrafts()) return;
    for (const tab of tabs) {
      if (tab.markdown !== tab.baselineMarkdown) {
        saveDraft(tab.id, tab.name ?? suggestNameFromContent(tab.markdown), tab.markdown);
      }
    }
  };

  const hasUnsavedChanges = tabs.some((tab) =>
    tab.markdown !== tab.baselineMarkdown && !isDraftSaved(tab.id, tab.markdown)
  );
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [hasUnsavedChanges]);

  const closeTab = useCallback(
    (tabId: string) => {
      const tab = tabs.find((item) => item.id === tabId);
      if (!tab) return;
      if (
        tab.markdown !== tab.baselineMarkdown &&
        !isDraftSaved(tab.id, tab.markdown) &&
        !window.confirm("Discard unsaved changes?")
      )
        return;

      const closingIndex = tabs.findIndex((item) => item.id === tabId);
      const remaining = tabs.filter((item) => item.id !== tabId);
      setTabs(remaining);
      delete lastSnapshotRef.current[tabId];
      unbindDraft(tabId);

      if (activeTabId === tabId) {
        const next =
          remaining[Math.min(closingIndex, remaining.length - 1)] ?? null;
        setActiveTabId(next?.id ?? null);
      }
      if (remaining.length === 0) setSaveStatus("idle");
    },
    [activeTabId, isDraftSaved, tabs, unbindDraft]
  );

  const closeFile = useCallback(() => {
    if (!activeDoc) return;
    closeTab(activeDoc.id);
  }, [activeDoc, closeTab]);

  const switchActiveTab = useCallback(
    (direction: -1 | 1) => {
      if (!activeDoc || tabs.length < 2) return;
      const activeIndex = tabs.findIndex((tab) => tab.id === activeDoc.id);
      if (activeIndex === -1) return;
      const nextIndex = (activeIndex + direction + tabs.length) % tabs.length;
      setActiveTabId(tabs[nextIndex].id);
    },
    [activeDoc, tabs]
  );

  const findInActiveEditor = useCallback(
    (
      query: string,
      direction: -1 | 0 | 1 = 0,
      options: FindOptions = {}
    ): FindResult =>
      editorRef.current?.find(query, direction, options) ?? {
        current: 0,
        total: 0,
      },
    []
  );

  const replaceCurrentInActiveEditor = useCallback(
    (
      query: string,
      replacement: string,
      options: FindOptions = {}
    ): FindResult =>
      editorRef.current?.replaceCurrent(query, replacement, options) ?? {
        current: 0,
        total: 0,
      },
    []
  );

  const replaceAllInActiveEditor = useCallback(
    (
      query: string,
      replacement: string,
      options: FindOptions = {}
    ): number =>
      editorRef.current?.replaceAll(query, replacement, options) ?? 0,
    []
  );

  const clearFindInActiveEditor = useCallback(() => {
    editorRef.current?.clearFind();
  }, []);

  const clearSourceSync = useCallback(() => {
    if (sourceSyncTimerRef.current === null) return;
    window.clearTimeout(sourceSyncTimerRef.current);
    sourceSyncTimerRef.current = null;
  }, []);

  const updateMarkdown = useCallback((tab: OpenDoc, markdown: string) => {
    if (!desktop) {
      saveDraft(tab.id, tab.name ?? suggestNameFromContent(markdown), markdown);
    }
    setTabs((current) =>
      current.map((item) => item.id === tab.id ? { ...item, markdown } : item)
    );
  }, [saveDraft]);

  const updateActiveMarkdown = useCallback(
    (markdown: string) => {
      if (!activeDoc) return;
      clearSourceSync();
      updateMarkdown(activeDoc, markdown);
    },
    [activeDoc, clearSourceSync, updateMarkdown]
  );

  const updateMarkdownFromSource = useCallback(
    (markdown: string) => {
      if (!activeDoc) return;
      const tabId = activeDoc.id;
      updateMarkdown(activeDoc, markdown);

      clearSourceSync();
      if (viewModeRef.current !== "split") return;
      sourceSyncTimerRef.current = window.setTimeout(() => {
        sourceSyncTimerRef.current = null;
        if (
          activeTabIdRef.current === tabId &&
          viewModeRef.current === "split"
        ) {
          editorRef.current?.setMarkdown(markdown);
        }
      }, 180);
    },
    [activeDoc, clearSourceSync, updateMarkdown]
  );

  const cycleViewMode = useCallback(() => {
    const next: ViewMode =
      viewMode === "visual"
        ? "source"
        : viewMode === "source"
          ? "split"
          : "visual";
    clearSourceSync();
    if (next === "visual") {
      editorRef.current?.setMarkdown(activeMarkdown);
    }
    if (next === "source") setFindOpen(false);
    setViewMode(next);
  }, [activeMarkdown, clearSourceSync, viewMode]);

  useEffect(() => {
    clearSourceSync();
  }, [activeDoc?.id, clearSourceSync, viewMode]);

  useEffect(() => () => clearSourceSync(), [clearSourceSync]);

  const savingTabsRef = useRef(new Set<string>());
  const saveDoc = useCallback(async (target: OpenDoc, immediate = false, saveAs = false) => {
    const saving = savingTabsRef.current;
    if (saving.has(target.id)) return;
    saving.add(target.id);
    const { markdown } = target;
    let { path, name } = target;
    try {
      if (desktop) {
        if (saveAs || !path) {
          path = await desktop.saveAsDialog(name ?? suggestNameFromContent(markdown));
          if (!path) return;
        }
        setSaveStatus("saving");
        await desktop.writeFile(path, markdown);
        name = undefined;
        window.dispatchEvent(new CustomEvent("prettymd-file-saved", { detail: path }));
        const now = Date.now();
        const last = lastSnapshotRef.current[target.id] ?? { at: 0, md: "" };
        if (immediate || now - last.at > 60_000 || last.md !== markdown) {
          desktop.snapshot(path, markdown).catch(console.error);
          lastSnapshotRef.current[target.id] = { at: now, md: markdown };
        }
      } else {
        name ??= suggestNameFromContent(markdown);
        if (!/\.(?:md|markdown|mdx|mdown|mkd)$/i.test(name)) name += ".md";
        downloadMarkdown(name, markdown);
      }

      const now = Date.now();
      setStatusNow(now);
      setTabs((current) =>
        current.map((tab) =>
          tab.id === target.id
            ? {
                ...tab,
                path,
                name,
                baselineMarkdown: markdown,
                savedAt: now,
                loadKey: path !== tab.path ? `saved:${now}` : tab.loadKey,
              }
            : tab
        )
      );
      setSaveStatus("saved");
      window.setTimeout(() => {
        setSaveStatus((status) => (status === "saved" ? "idle" : status));
      }, 1500);
    } catch (error) {
      console.error("Save failed", error);
      setSaveStatus("error");
    } finally {
      saving.delete(target.id);
    }
  }, []);

  const saveActiveAs = useCallback(async () => {
    if (activeDoc) await saveDoc(activeDoc, true, true);
  }, [activeDoc, saveDoc]);

  const persist = useCallback(async (immediate = false) => {
    if (activeDoc) await saveDoc(activeDoc, immediate);
  }, [activeDoc, saveDoc]);

  // Track dirty state for the status indicator. Auto-save is no longer
  // tied to individual keystrokes — it only fires on Cmd/Ctrl+S or on the
  // 5-minute periodic timer below.
  useEffect(() => {
    if (!activeDoc) return;
    const isDirty = activeDoc.markdown !== activeDoc.baselineMarkdown;
    setSaveStatus((s) => {
      if (s === "saving" || s === "saved" || s === "error") return s;
      return isDirty ? "dirty" : "idle";
    });
  }, [activeDoc]);

  // Periodic auto-save: every 5 minutes, save any dirty path-backed tab.
  const periodicSaveRef = useRef<() => void>(() => {});
  useEffect(() => {
    periodicSaveRef.current = () => {
      tabs.forEach((tab) => {
        if (tab.path && tab.markdown !== tab.baselineMarkdown) {
          saveDoc(tab, false);
        }
      });
    };
  }, [saveDoc, tabs]);
  useEffect(() => {
    if (tabs.length === 0) return;
    const id = window.setInterval(
      () => periodicSaveRef.current(),
      5 * 60 * 1000
    );
    return () => window.clearInterval(id);
  }, [tabs.length]);

  // Type-anywhere: when a doc is open and no other input/menu has focus,
  // route the next printable keystroke into the editor.
  useEffect(() => {
    if (!activeDoc) return;
    const isPrintable = (e: KeyboardEvent) => {
      // Allow plain or Shift-only single-char keys plus a few editing keys.
      if (e.key.length === 1) return true;
      return e.key === "Enter" || e.key === "Backspace" || e.key === "Tab";
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (helpOpen || historyOpen || settingsOpen || findOpen) return;
      if (slashController.state.open) return;
      if (!isPrintable(e)) return;
      const active = document.activeElement as HTMLElement | null;
      if (active) {
        const tag = active.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        if (active.isContentEditable || active.closest("button, a, select, [role=button]")) return; // editor (or another CE field) already handles it
      }
      // Restore selection (or place at end on first focus). The same key
      // event then naturally produces an `input`/`beforeinput` against the
      // now-focused editor, so we don't manually insert text.
      if (viewModeRef.current === "source") {
        sourceEditorRef.current?.focus();
      } else {
        editorRef.current?.focusRestore();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeDoc, findOpen, helpOpen, historyOpen, settingsOpen]);

  // Cmd/Ctrl+S handler in renderer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (!desktop && e.key === "/") {
        e.preventDefault();
        setHelpOpen((open) => !open);
        return;
      }
      if ((e.key === "m" || e.key === "M") && e.shiftKey) {
        e.preventDefault();
        cycleViewMode();
        return;
      }
      if (e.key === "f" || e.key === "F") {
        if (
          viewModeRef.current === "source" ||
          sourceEditorRef.current?.isFocused()
        ) {
          return;
        }
        e.preventDefault();
        if (activeDoc) setFindOpen(true);
        return;
      }
      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        if (e.shiftKey) {
          saveActiveAs();
        } else {
          persist(true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeDoc, cycleViewMode, persist, saveActiveAs]);

  // Tab switching: Cmd+Option+Left/Right on macOS, Ctrl+Alt+Left/Right elsewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod =
        isMac ? e.metaKey : e.ctrlKey;
      if (!mod || !e.altKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      switchActiveTab(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [switchActiveTab]);

  // Drag & drop on the window (works in landing & editor)
  useEffect(() => {
    const onEnter = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
        setDragDepth((d) => d + 1);
        setIsDragging(true);
      }
    };
    const onOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    };
    const onLeave = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      setDragDepth((d) => {
        const n = Math.max(0, d - 1);
        if (n === 0) setIsDragging(false);
        return n;
      });
    };
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDragDepth(0);
      setIsDragging(false);
      const file = event.dataTransfer.files[0];
      if (!file) return;
      const path = desktop?.pathForFile(file);
      if (path) void openFromPath(path);
      else void openBrowserFile(file);
    };

    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [openBrowserFile, openFromPath]);

  // Menu IPC events
  useEffect(() => {
    if (!desktop) return;
    const offs: Array<() => void> = [];
    offs.push(desktop.on("menu:new", () => newFile()));
    offs.push(desktop.on("menu:open", () => browse()));
    offs.push(desktop.on("menu:save", () => persist(true)));
    offs.push(desktop.on("menu:save-as", () => saveActiveAs()));
    offs.push(desktop.on("menu:close-file", () => closeFile()));
    offs.push(desktop.on("menu:toggle-theme", () => cycle()));
    offs.push(desktop.on("menu:history", () => setHistoryOpen(true)));
    offs.push(desktop.on("menu:cheatsheet", () => setHelpOpen((v) => !v)));
    offs.push(
      desktop.on("file:open-request", (filePath: string) => {
        openFromPath(filePath);
      })
    );
    desktop.rendererReady();
    return () => offs.forEach((off) => off());
  }, [
    browse,
    closeFile,
    cycle,
    newFile,
    openFromPath,
    persist,
    saveActiveAs,
  ]);

  // Embedded documents and local Markdown links ask the app to open their
  // target through a DOM event, keeping node views independent from tab state.
  useEffect(() => {
    const onOpenEmbedded = (event: Event) => {
      const filePath = (event as CustomEvent<string>).detail;
      if (filePath) openFromPath(filePath);
    };
    window.addEventListener("prettymd-open-file", onOpenEmbedded);
    return () =>
      window.removeEventListener("prettymd-open-file", onOpenEmbedded);
  }, [openFromPath]);

  const dirty =
    activeDoc !== null && activeDoc.markdown !== activeDoc.baselineMarkdown;

  // Status text
  let statusText = "";
  let statusTone: "muted" | "accent" | "subtle" | "danger" = "subtle";
  if (saveStatus === "saving") {
    statusText = "Saving…";
    statusTone = "accent";
  } else if (saveStatus === "saved") {
    statusText = desktop ? "Saved just now" : "Download started";
    statusTone = "muted";
  } else if (saveStatus === "error") {
    statusText = desktop ? "Save failed" : "Download failed";
    statusTone = "danger";
  } else if (dirty && activeDoc?.path) {
    statusText = activeDoc.savedAt
      ? `Unsaved changes · saved ${relativeSaveTime(
          activeDoc.savedAt,
          statusNow
        )}`
      : "Unsaved changes · not saved yet";
    statusTone = "muted";
  } else if (dirty && activeDoc && isDraftSaved(activeDoc.id, activeDoc.markdown)) {
    statusText = "Draft saved in this browser";
    statusTone = "muted";
  } else if (dirty && !activeDoc?.path) {
    statusText = keepBrowserDrafts && browserDraftError ? "Draft could not be saved" : "Unsaved";
    statusTone = "muted";
  } else if (activeDoc && !activeDoc.savedAt) {
    statusText = desktop ? "Not saved yet" : "";
    statusTone = "subtle";
  } else if (activeDoc) {
    statusText = `${desktop ? "Saved" : "Downloaded"} ${relativeSaveTime(activeDoc.savedAt, statusNow)}`;
    statusTone = "subtle";
  }

  const ThemeIcon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;
  const ViewModeIcon =
    viewMode === "visual" ? Code2 : viewMode === "source" ? Columns2 : Eye;
  const nextViewModeLabel =
    viewMode === "visual"
      ? "Source"
      : viewMode === "source"
        ? "Split"
        : "Visual";

  const browserDraftsPanel = !desktop ? (
    <BrowserDraftsPanel
      enabled={keepBrowserDrafts}
      drafts={savedBrowserDrafts}
      error={browserDraftError}
      onEnable={startKeepingDrafts}
      onDisableAndClear={() => {
        if (savedBrowserDrafts.length === 0 || window.confirm("Turn off browser drafts and delete all saved drafts on this device?")) {
          disableDrafts();
        }
      }}
      onOpenDraft={openBrowserDraft}
      onDeleteDraft={(id) => {
        if (window.confirm("Delete this saved browser draft?")) removeDraft(id);
      }}
    />
  ) : undefined;

  return (
    <div className={`relative h-full w-full bg-bg text-text ${desktop ? "" : "prettymd-web"}`}>
      {!desktop && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.markdown,.mdx,.mdown,.mkd,.txt,text/markdown,text/plain"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void openBrowserFile(file);
            event.currentTarget.value = "";
          }}
        />
      )}
      {!activeDoc ? (
        <Landing
          onOpenPath={openFromPath}
          onBrowse={browse}
          onNewFile={newFile}
          onOpenSample={openSample}
          browserDrafts={browserDraftsPanel}
          theme={mode}
          onCycleTheme={cycle}
          isDragging={isDragging}
        />
      ) : (
        <div className="flex h-full w-full flex-col">
          {/* Title bar */}
          <header className="drag-region relative flex h-11 items-center justify-between gap-2 border-b bg-surface/70 px-3 backdrop-blur">
            <div
              className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-[12.5px] text-muted"
              style={{
                paddingLeft: desktop && isMac ? 64 : 8,
              }}
            >
              {tabs.map((tab) => {
                const tabDirty = tab.markdown !== tab.baselineMarkdown &&
                  !isDraftSaved(tab.id, tab.markdown);
                const active = tab.id === activeDoc.id;
                const tabName = tab.name ?? basename(tab.path);
                return (
                  <div
                    key={tab.id}
                    className={`no-drag group flex h-8 max-w-[180px] shrink-0 items-center rounded-md border transition-colors ${
                      active
                        ? "border-border bg-elevated text-text shadow-pop"
                        : "border-transparent text-muted hover:bg-elevated/70 hover:text-text"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTabId(tab.id)}
                      className="flex min-w-0 items-center gap-1.5 px-2 text-left"
                      title={tab.path ?? tabName}
                      aria-current={active ? "true" : undefined}
                    >
                      <Sparkles size={12} className={active ? "text-accent" : "text-subtle"} />
                      <span className="truncate font-medium">{tabName}</span>
                      {tabDirty && <span className="shrink-0 text-subtle" aria-label="Unsaved changes">•</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => closeTab(tab.id)}
                      aria-label={`Close ${tabName}`}
                      className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-subtle opacity-0 transition-opacity hover:bg-bg hover:text-text focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <X size={11} />
                    </button>
                  </div>
                );
              })}
              <IconButton
                title={desktop ? "New tab (Cmd/Ctrl+N)" : "New tab"}
                onClick={newFile}
                icon={<Plus size={14} />}
              />
              <span
                className={`ml-1 shrink-0 truncate text-[11.5px] ${
                  statusTone === "accent"
                    ? "text-accent"
                    : statusTone === "danger"
                      ? "text-red-400"
                      : statusTone === "muted"
                        ? "text-muted"
                        : "text-subtle"
                }`}
              >
                {statusText}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <SettingsMenu
                open={settingsOpen}
                onOpen={() => setSettingsOpen(true)}
                onClose={() => setSettingsOpen(false)}
                font={font}
                editorWidth={editorWidth}
                fontSize={fontSize}
                onFontChange={setFont}
                onWidthChange={setEditorWidth}
                onFontSizeChange={setFontSize}
                browserDrafts={browserDraftsPanel}
              />
              <IconButton
                title={`Theme: ${mode}`}
                onClick={cycle}
                icon={<ThemeIcon size={14} />}
              />
              <IconButton
                title={`View: ${viewMode[0].toUpperCase()}${viewMode.slice(1)} — switch to ${nextViewModeLabel} (Cmd/Ctrl+Shift+M)`}
                onClick={cycleViewMode}
                icon={<ViewModeIcon size={14} />}
                active={viewMode !== "visual"}
              />
              <IconButton
                title="Outline"
                onClick={() => setOutlineOpen((value) => !value)}
                icon={<ListTree size={14} />}
                active={outlineOpen}
              />
              {desktop ? (
                <>
                  <IconButton
                    title="Version history (Cmd/Ctrl+Shift+H)"
                    onClick={() => setHistoryOpen(true)}
                    icon={<HistoryIcon size={14} />}
                  />
                  {activeDoc.path && (
                    <IconButton
                      title="Reveal in folder"
                      onClick={() => {
                        if (activeDoc.path) void desktop?.revealFile(activeDoc.path);
                      }}
                      icon={<Folder size={14} />}
                    />
                  )}
                </>
              ) : (
                <IconButton title="Open file" onClick={browse} icon={<FolderOpen size={14} />} />
              )}
              <IconButton
                title={desktop ? "Save (Cmd/Ctrl+S)" : "Download Markdown (Cmd/Ctrl+S)"}
                onClick={() => persist(true)}
                icon={desktop ? <Save size={14} /> : <Download size={14} />}
              />
              <IconButton
                title="Cheatsheet (Cmd/Ctrl+/)"
                onClick={() => setHelpOpen((v) => !v)}
                icon={<HelpCircle size={14} />}
              />
              <IconButton
                title={desktop ? "Close tab (Cmd/Ctrl+W)" : "Close tab"}
                onClick={closeFile}
                icon={<X size={14} />}
              />
            </div>
          </header>

          {/* Editor area */}
          <div
            className={`prettymd-editor-workspace relative flex-1 min-h-0 overflow-hidden ${
              viewMode === "split" ? "prettymd-split-view" : ""
            }`}
          >
            {viewMode !== "source" && (
              <section
                key="visual-pane"
                className={`prettymd-visual-pane min-h-0 overflow-y-auto ${
                  viewMode === "split" ? "prettymd-pane" : "h-full"
                }`}
                aria-label="Visual editor"
                onFocusCapture={() => {
                  lastFocusedPaneRef.current = "visual";
                }}
                onMouseDown={(e) => {
                  // Click-anywhere → focus editor at last cursor position.
                  // Bail if the click landed on the prose itself (default behaviour),
                  // or on an interactive control inside this scroll area.
                  const target = e.target as HTMLElement | null;
                  if (!target) return;
                  if (
                    target.closest(
                      ".editor-prose, button, a, input, textarea, [role='dialog'], [role='menu']"
                    )
                  )
                    return;
                  editorRef.current?.focusRestore();
                }}
              >
                {viewMode === "split" && <PaneLabel label="Visual" />}
                <Suspense fallback={
                  activeMarkdown === sampleMarkdown ? (
                    <div className="editor-prose prettymd-sample-preview mx-auto w-full max-w-[var(--editor-max-width)] px-[var(--editor-pad-x)] py-12">
                      <h1>{sampleHeading.replace(/^#\s+/, "")}</h1>
                      <p>{sampleIntro}</p>
                      <p role="status" className="text-sm text-muted">Opening the editor…</p>
                    </div>
                  ) : (
                    <p className="px-6 py-4 text-sm text-muted" role="status">Opening the editor…</p>
                  )
                }>
                  <Editor
                    key={`${activeDoc.id}:${activeDoc.loadKey}`}
                    ref={editorRef}
                    initialMarkdown={activeDoc.markdown}
                    filePath={activeDoc.path}
                    onChange={updateActiveMarkdown}
                    onOpenPath={openFromPath}
                  />
                </Suspense>
              </section>
            )}
            {viewMode !== "visual" && (
              <section
                key="source-pane"
                className={`prettymd-source-pane min-h-0 ${
                  viewMode === "split" ? "prettymd-pane" : "h-full"
                }`}
                aria-label="Markdown source editor"
                onFocusCapture={() => {
                  lastFocusedPaneRef.current = "source";
                }}
              >
                {viewMode === "split" && (
                  <PaneLabel label="Markdown source" detail="Live" />
                )}
                <div className="min-h-0 flex-1">
                  <Suspense fallback={<p className="px-6 py-4 text-sm text-muted" role="status">Loading editor…</p>}>
                    <SourceEditor
                      key={`${activeDoc.id}:${activeDoc.loadKey}`}
                      ref={sourceEditorRef}
                      markdown={activeMarkdown}
                      onChange={updateMarkdownFromSource}
                      autoFocus={viewMode === "source"}
                    />
                  </Suspense>
                </div>
              </section>
            )}
            {isDragging && (
              <div className="pointer-events-none absolute inset-4 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/40 text-[14px] font-medium text-accent backdrop-blur-sm animate-fade-in">
                Drop to open
              </div>
            )}
          </div>

          {/* Stats badge */}
          <StatsBadge markdown={activeMarkdown} />
        </div>
      )}

      <FindReplacePanel
        open={findOpen && !!activeDoc}
        activeKey={activeDoc ? `${activeDoc.id}:${activeDoc.loadKey}` : null}
        onClose={() => setFindOpen(false)}
        onFind={findInActiveEditor}
        onReplaceCurrent={replaceCurrentInActiveEditor}
        onReplaceAll={replaceAllInActiveEditor}
        onClear={clearFindInActiveEditor}
      />
      <OutlinePanel
        open={outlineOpen && !!activeDoc}
        items={outlineItems}
        onClose={() => setOutlineOpen(false)}
        onPick={(index) => {
          const item = outlineItems[index];
          if (
            item &&
            (viewMode === "source" ||
              (viewMode === "split" &&
                lastFocusedPaneRef.current === "source"))
          ) {
            sourceEditorRef.current?.focusLine(item.line);
          } else {
            editorRef.current?.focusHeading(index);
          }
        }}
      />
      <SlashMenu />
      <HelpPanel open={helpOpen} onClose={() => setHelpOpen(false)} />
      <HistoryPanel
        open={historyOpen}
        filePath={activeDoc?.path ?? null}
        currentMarkdown={activeMarkdown}
        onClose={() => setHistoryOpen(false)}
        onRevert={(md) => {
          if (!window.confirm("Replace current document with this snapshot?"))
            return;
          // Snapshot the current state before reverting so it isn't lost
          if (activeDoc?.path) {
            desktop?.snapshot(activeDoc.path, activeMarkdown).catch(() => {});
          }
          setTabs((cur) =>
            cur.map((tab) =>
              tab.id === activeDoc?.id
                ? {
                    ...tab,
                    markdown: md,
                    loadKey: `revert:${Date.now()}`,
                  }
                : tab
            )
          );
          setHistoryOpen(false);
        }}
      />
    </div>
  );
}

function IconButton({
  icon,
  onClick,
  title,
  active = false,
}: {
  icon: React.ReactNode;
  onClick: () => void;
  title: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`no-drag flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
        active
          ? "bg-accent-soft text-accent"
          : "text-muted hover:bg-elevated hover:text-text"
      }`}
    >
      {icon}
    </button>
  );
}

function PaneLabel({ label, detail }: { label: string; detail?: string }) {
  return (
    <div className="prettymd-pane-label sticky top-0 z-10 flex items-center justify-between border-b bg-surface/90 px-3 backdrop-blur">
      <span>{label}</span>
      {detail && <span className="text-accent">{detail}</span>}
    </div>
  );
}

function OutlinePanel({
  open,
  items,
  onClose,
  onPick,
}: {
  open: boolean;
  items: OutlineItem[];
  onClose: () => void;
  onPick: (index: number) => void;
}) {
  if (!open) return null;

  return (
    <aside className="no-drag fixed bottom-4 right-3 top-12 z-30 flex w-[min(300px,calc(100vw-24px))] flex-col rounded-lg border bg-surface/95 shadow-pop backdrop-blur">
      <header className="flex h-10 items-center justify-between border-b px-3">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-text">
          <ListTree size={14} className="text-accent" />
          Outline
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-text"
          title="Close outline"
        >
          <X size={14} />
        </button>
      </header>
      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-[12.5px] text-subtle">
          No headings
        </div>
      ) : (
        <nav className="flex-1 overflow-y-auto py-2">
          {items.map((item) => (
            <button
              key={`${item.index}:${item.text}`}
              type="button"
              onClick={() => onPick(item.index)}
              className="block w-full truncate px-3 py-1.5 text-left text-[12.5px] text-muted transition-colors hover:bg-elevated hover:text-text"
              style={{ paddingLeft: `${12 + (item.level - 1) * 14}px` }}
              title={item.text}
            >
              {item.text}
            </button>
          ))}
        </nav>
      )}
    </aside>
  );
}

/** Words: split on whitespace, drop empties.
 *  Pages: rough 250 words/page (US standard double-spaced). */
function computeStats(md: string) {
  const chars = md.length;
  const words = md.trim().length === 0 ? 0 : md.trim().split(/\s+/).length;
  const pages = Math.max(1, Math.ceil(words / 250));
  return { chars, words, pages };
}

function StatsBadge({ markdown }: { markdown: string }) {
  const { chars, words, pages } = computeStats(markdown);
  const fmt = (n: number) => n.toLocaleString();
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-30 flex items-center gap-2.5 rounded-full border bg-elevated/90 px-3 py-1.5 text-[11.5px] font-medium tabular-nums text-muted shadow-soft backdrop-blur"
      title={`${fmt(pages)} ${pages === 1 ? "page" : "pages"} · ${fmt(words)} words · ${fmt(chars)} characters`}
    >
      <span>
        <span className="text-text">{fmt(pages)}</span>{" "}
        <span className="text-subtle">{pages === 1 ? "pg" : "pgs"}</span>
      </span>
      <span className="h-3 w-px bg-border/80" />
      <span>
        <span className="text-text">{fmt(words)}</span>{" "}
        <span className="text-subtle">words</span>
      </span>
      <span className="h-3 w-px bg-border/80" />
      <span>
        <span className="text-text">{fmt(chars)}</span>{" "}
        <span className="text-subtle">chars</span>
      </span>
    </div>
  );
}
