// Body-font catalog for the editor. The CSS variable `--editor-font` carries
// the active stack; <html data-font="<id>"> is also set so per-font tweaks
// (e.g. line-height) can hang off it.

export interface BodyFont {
  id: string;
  label: string;
  /** One-word vibe/category shown in the picker */
  flavor: string;
  /** CSS font-family stack */
  stack: string;
}

const SERIF_FALLBACK = `Georgia, "Times New Roman", serif`;
const SANS_FALLBACK = `-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif`;
const MONO_FALLBACK = `ui-monospace, SFMono-Regular, Menlo, monospace`;

export const BODY_FONTS: BodyFont[] = [
  {
    id: "inter",
    label: "Inter",
    flavor: "Modern sans",
    stack: `"Inter Variable", ${SANS_FALLBACK}`,
  },
  {
    id: "apple-system",
    label: "Apple System",
    flavor: "Native UI",
    stack: `-apple-system, BlinkMacSystemFont, system-ui, sans-serif`,
  },
  {
    id: "segoe",
    label: "Segoe UI",
    flavor: "Windows UI",
    stack: `"Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`,
  },
  {
    id: "roboto",
    label: "Roboto",
    flavor: "Google sans",
    stack: `"Roboto Variable", ${SANS_FALLBACK}`,
  },
  {
    id: "plex-sans",
    label: "IBM Plex Sans",
    flavor: "Technical sans",
    stack: `"IBM Plex Sans", ${SANS_FALLBACK}`,
  },
  {
    id: "newsreader",
    label: "Newsreader",
    flavor: "Modern serif",
    stack: `"Newsreader Variable", ${SERIF_FALLBACK}`,
  },
  {
    id: "lora",
    label: "Lora",
    flavor: "Warm serif",
    stack: `"Lora Variable", ${SERIF_FALLBACK}`,
  },
  {
    id: "source-serif",
    label: "Source Serif 4",
    flavor: "Clean serif",
    stack: `"Source Serif 4 Variable", ${SERIF_FALLBACK}`,
  },
  {
    id: "crimson",
    label: "Crimson Pro",
    flavor: "Book serif",
    stack: `"Crimson Pro Variable", ${SERIF_FALLBACK}`,
  },
  {
    id: "garamond",
    label: "EB Garamond",
    flavor: "Classic serif",
    stack: `"EB Garamond Variable", ${SERIF_FALLBACK}`,
  },
  {
    id: "source-code",
    label: "Source Code Pro",
    flavor: "Monospace",
    stack: `"Source Code Pro Variable", ${MONO_FALLBACK}`,
  },
  {
    id: "jetbrains",
    label: "JetBrains Mono",
    flavor: "Monospace",
    stack: `"JetBrains Mono Variable", ${MONO_FALLBACK}`,
  },
];

export function findFont(id: string | undefined): BodyFont {
  return BODY_FONTS.find((f) => f.id === id) ?? BODY_FONTS[0];
}

export function applyFont(id: string) {
  const font = findFont(id);
  document.documentElement.style.setProperty("--editor-font", font.stack);
  document.documentElement.dataset.font = font.id;
}
