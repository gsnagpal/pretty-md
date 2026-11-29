import { useCallback, useEffect, useRef, useState } from "react";
import { desktop } from "./platform";

const preferenceKey = "pretty-md:keep-drafts";
const draftPrefix = "pretty-md:draft:";

export interface BrowserDraft {
  id: string;
  name: string;
  markdown: string;
  updatedAt: number;
  revision: string;
}

function draftKeys(): string[] {
  return Object.keys(localStorage).filter((key) => key.startsWith(draftPrefix));
}

function readDraft(key: string): BrowserDraft | null {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  try {
    const draft = JSON.parse(raw) as Partial<BrowserDraft>;
    if (
      typeof draft.id === "string" && key === draftPrefix + draft.id &&
      typeof draft.name === "string" && typeof draft.markdown === "string" &&
      typeof draft.updatedAt === "number" && Number.isFinite(draft.updatedAt) &&
      typeof draft.revision === "string"
    ) {
      return draft as BrowserDraft;
    }
  } catch {
    // Ignore unreadable records without disturbing other drafts.
  }
  return null;
}

function newestFirst(a: BrowserDraft, b: BrowserDraft) {
  return b.updatedAt - a.updatedAt;
}

interface DraftStorage {
  enabled: boolean;
  drafts: BrowserDraft[];
  error: string | null;
}

function readStorage(): DraftStorage {
  if (desktop) return { enabled: false, drafts: [], error: null };
  try {
    return {
      enabled: localStorage.getItem(preferenceKey) === "1",
      drafts: draftKeys().map(readDraft).filter((draft) => draft !== null).sort(newestFirst),
      error: null,
    };
  } catch {
    return {
      enabled: false,
      drafts: [],
      error: "Browser storage is unavailable. Download a Markdown copy to keep your edits.",
    };
  }
}

export function useBrowserDrafts() {
  const [storage, setStorage] = useState(readStorage);
  const bindings = useRef(new Map<string, BrowserDraft>());

  useEffect(() => {
    if (desktop) return;
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage) return;
      if (event.key === null || event.key === preferenceKey || event.key.startsWith(draftPrefix)) {
        setStorage(readStorage());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setError = useCallback((error: string) => {
    setStorage((current) => ({ ...current, error }));
  }, []);

  const enable = useCallback(() => {
    if (desktop) return false;
    try {
      localStorage.setItem(preferenceKey, "1");
      setStorage(readStorage());
      return true;
    } catch {
      setError("Browser storage is unavailable. Download a Markdown copy to keep your edits.");
      return false;
    }
  }, [setError]);

  const save = useCallback((tabId: string, name: string, markdown: string) => {
    if (desktop) return;
    try {
      if (localStorage.getItem(preferenceKey) !== "1") return;
      const previous = bindings.current.get(tabId);
      const id = previous?.id ?? tabId;
      const current = readDraft(draftPrefix + id);
      if (current?.name === name && current.markdown === markdown) {
        bindings.current.set(tabId, current);
        return;
      }

      // Keep an independently edited copy if another browser tab changed this draft.
      const draftId = current && current.revision !== previous?.revision
        ? crypto.randomUUID()
        : id;
      const draft: BrowserDraft = {
        id: draftId,
        name,
        markdown,
        updatedAt: Date.now(),
        revision: crypto.randomUUID(),
      };
      localStorage.setItem(draftPrefix + draft.id, JSON.stringify(draft));
      bindings.current.set(tabId, draft);
      setStorage((state) => ({
        enabled: state.enabled,
        drafts: [draft, ...state.drafts.filter((item) => item.id !== draft.id)].sort(newestFirst),
        error: null,
      }));
    } catch {
      setError("Could not save a browser draft. Download a Markdown copy to keep your edits.");
    }
  }, [setError]);

  const bind = useCallback((tabId: string, draft: BrowserDraft) => {
    bindings.current.set(tabId, draft);
  }, []);

  const unbind = useCallback((tabId: string) => {
    bindings.current.delete(tabId);
  }, []);

  const draftIdForTab = useCallback((tabId: string) => {
    return bindings.current.get(tabId)?.id ?? tabId;
  }, []);

  const remove = useCallback((draftId: string) => {
    try {
      localStorage.removeItem(draftPrefix + draftId);
      setStorage(readStorage());
    } catch {
      setError("Could not delete this draft. You can clear Pretty MD’s site data in your browser settings.");
    }
  }, [setError]);

  const disableAndClear = useCallback(() => {
    try {
      localStorage.removeItem(preferenceKey);
      draftKeys().forEach((key) => localStorage.removeItem(key));
      bindings.current.clear();
      setStorage(readStorage());
    } catch {
      setStorage(readStorage());
      setError("Could not clear all drafts. You can clear Pretty MD’s site data in your browser settings.");
    }
  }, [setError]);

  const isSaved = (tabId: string, markdown: string) => {
    if (!storage.enabled) return false;
    return storage.drafts.some((draft) => draft.id === draftIdForTab(tabId) && draft.markdown === markdown);
  };

  return { ...storage, enable, save, bind, unbind, draftIdForTab, remove, disableAndClear, isSaved };
}
