import { getSettings, setSettings } from "./platform";
import { useEffect, useState, useCallback } from "react";
import type { EditorWidth } from "../types";
import { applyFont } from "./fonts";

export const WIDTH_PRESETS: Array<{
  id: EditorWidth;
  label: string;
  maxWidth: string;
  padX: string;
}> = [
  { id: "narrow", label: "Narrow", maxWidth: "620px", padX: "2.5rem" },
  { id: "medium", label: "Medium", maxWidth: "760px", padX: "2.5rem" },
  { id: "wide", label: "Wide", maxWidth: "920px", padX: "3rem" },
  // Full uses the whole viewport with a small breathing margin and removes
  // the usual centered column.
  { id: "full", label: "Full", maxWidth: "100%", padX: "1.25rem" },
];

export const FONT_SIZE_MIN = 13;
export const FONT_SIZE_MAX = 24;
export const FONT_SIZE_DEFAULT = 17;

function clampFontSize(n: number) {
  if (!Number.isFinite(n)) return FONT_SIZE_DEFAULT;
  return Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, Math.round(n)));
}

function findWidth(id: EditorWidth | string | undefined) {
  return WIDTH_PRESETS.find((w) => w.id === id) ?? WIDTH_PRESETS[1];
}

export function applyEditorWidth(id: EditorWidth) {
  const w = findWidth(id);
  document.documentElement.style.setProperty("--editor-max-width", w.maxWidth);
  document.documentElement.style.setProperty("--editor-pad-x", w.padX);
  document.documentElement.dataset.width = w.id;
}

export function applyFontSize(px: number) {
  const n = clampFontSize(px);
  document.documentElement.style.setProperty("--editor-font-size", `${n}px`);
}

export function useEditorPrefs() {
  const [font, setFontState] = useState<string>("inter");
  const [editorWidth, setEditorWidthState] = useState<EditorWidth>("medium");
  const [fontSize, setFontSizeState] = useState<number>(FONT_SIZE_DEFAULT);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    getSettings().then((s) => {
      if (!mounted) return;
      const f = (s.font as string) || "inter";
      const w = (s.editorWidth as EditorWidth) || "medium";
      const sz = clampFontSize((s.fontSize as number) || FONT_SIZE_DEFAULT);
      setFontState(f);
      setEditorWidthState(w);
      setFontSizeState(sz);
      applyFont(f);
      applyEditorWidth(w);
      applyFontSize(sz);
      setLoaded(true);
    }).catch(console.error);
    return () => {
      mounted = false;
    };
  }, []);

  const setFont = useCallback(async (id: string) => {
    setFontState(id);
    applyFont(id);
    await setSettings({ font: id });
  }, []);

  const setEditorWidth = useCallback(async (id: EditorWidth) => {
    setEditorWidthState(id);
    applyEditorWidth(id);
    await setSettings({ editorWidth: id });
  }, []);

  const setFontSize = useCallback(async (px: number) => {
    const n = clampFontSize(px);
    setFontSizeState(n);
    applyFontSize(n);
    await setSettings({ fontSize: n });
  }, []);

  return {
    font,
    editorWidth,
    fontSize,
    setFont,
    setEditorWidth,
    setFontSize,
    loaded,
  };
}
