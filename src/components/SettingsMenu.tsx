import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Settings as SettingsIcon, Minus, Plus } from "lucide-react";
import { BODY_FONTS } from "../lib/fonts";
import {
  WIDTH_PRESETS,
  FONT_SIZE_MIN,
  FONT_SIZE_MAX,
  FONT_SIZE_DEFAULT,
} from "../lib/prefs";
import type { EditorWidth } from "../types";

interface Props {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  font: string;
  editorWidth: EditorWidth;
  fontSize: number;
  onFontChange: (id: string) => void;
  onWidthChange: (id: EditorWidth) => void;
  onFontSizeChange: (px: number) => void;
  browserDrafts?: ReactNode;
}

export function SettingsMenu({
  open,
  onOpen,
  onClose,
  font,
  editorWidth,
  fontSize,
  onFontChange,
  onWidthChange,
  onFontSizeChange,
  browserDrafts,
}: Props) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const fontListRef = useRef<HTMLUListElement | null>(null);
  const [popPos, setPopPos] = useState<{ top: number; right: number } | null>(
    null
  );

  // Measure the trigger so the portaled popover can sit just below it.
  // Re-measure on open and on window resize.
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      setPopPos({
        top: r.bottom + 6,
        right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - 264)),
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  // Close on Escape. Outside-click is handled by a backdrop element
  // (rendered below) — that's more reliable in Electron than a
  // document-level event listener with contains/composedPath checks, which
  // proved fragile against drag-region and stacking-context interactions.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // When opened, scroll the active font into view and focus it so arrow
  // keys can navigate without an extra Tab press.
  useEffect(() => {
    if (!open) return;
    if (browserDrafts) {
      popoverRef.current?.focus();
      return;
    }
    const id = window.setTimeout(() => {
      const el = fontListRef.current?.querySelector<HTMLButtonElement>(
        `button[data-font-id="${font}"]`
      );
      el?.scrollIntoView({ block: "nearest" });
      el?.focus();
    }, 0);
    return () => window.clearTimeout(id);
    // We only want to run on open, not every font change — the per-change
    // scroll is handled inside onFontListKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Arrow-key navigation through the font list when the popover is open.
  const onFontListKey = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const idx = BODY_FONTS.findIndex((f) => f.id === font);
    const delta = e.key === "ArrowDown" ? 1 : -1;
    const next = (idx + delta + BODY_FONTS.length) % BODY_FONTS.length;
    onFontChange(BODY_FONTS[next].id);
    const el = fontListRef.current?.querySelector<HTMLButtonElement>(
      `button[data-font-id="${BODY_FONTS[next].id}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
    el?.focus();
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        onClick={() => (open ? onClose() : onOpen())}
        title={browserDrafts ? "Editor settings" : "Display settings"}
        aria-expanded={open}
        className={`no-drag flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
          open
            ? "bg-elevated text-text"
            : "text-muted hover:bg-elevated hover:text-text"
        }`}
      >
        <SettingsIcon size={14} />
      </button>

      {open && popPos && createPortal(
        <>
          {/* Backdrop: catches every click outside the popover. Portaled to
              document.body so it isn't a DOM child of the title bar's
              `-webkit-app-region: drag` element — which was eating clicks
              even with `no-drag` on the descendants. */}
          <div
            onClick={onClose}
            className="no-drag fixed inset-0 z-[1000]"
            aria-hidden="true"
          />
        <div
          ref={popoverRef}
          style={{ top: popPos.top, right: popPos.right }}
          className="no-drag fixed z-[1001] max-h-[calc(100dvh-64px)] w-64 max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl border bg-elevated shadow-pop animate-scale-in"
          role="dialog"
          aria-label={browserDrafts ? "Editor settings" : "Display settings"}
          tabIndex={-1}
        >
          {browserDrafts && <div className="border-b px-3.5 py-2.5">{browserDrafts}</div>}
          <div className="border-b px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-subtle">
              Page width
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1">
              {WIDTH_PRESETS.map((w) => (
                <button
                  key={w.id}
                  onClick={() => onWidthChange(w.id)}
                  className={`no-drag rounded-md border px-1 py-1.5 text-[11.5px] font-medium transition-colors ${
                    editorWidth === w.id
                      ? "border-accent/50 bg-accent-soft text-accent"
                      : "bg-surface text-muted hover:bg-bg hover:text-text"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-b px-3.5 py-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-subtle">
                Font size
              </div>
              <button
                onClick={() => onFontSizeChange(FONT_SIZE_DEFAULT)}
                disabled={fontSize === FONT_SIZE_DEFAULT}
                className="no-drag text-[10.5px] font-medium uppercase tracking-wider text-subtle transition-colors hover:text-text disabled:opacity-40"
                title="Reset to 17px"
              >
                Reset
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                onClick={() => onFontSizeChange(fontSize - 1)}
                disabled={fontSize <= FONT_SIZE_MIN}
                className="no-drag flex h-7 w-7 items-center justify-center rounded-md border bg-surface text-muted transition-colors hover:bg-bg hover:text-text disabled:opacity-40 disabled:hover:bg-surface"
                title={`Smaller (min ${FONT_SIZE_MIN}px)`}
              >
                <Minus size={12} />
              </button>
              <input
                type="range"
                min={FONT_SIZE_MIN}
                max={FONT_SIZE_MAX}
                step={1}
                value={fontSize}
                onChange={(e) => onFontSizeChange(Number(e.target.value))}
                className="no-drag flex-1 accent-accent"
              />
              <button
                onClick={() => onFontSizeChange(fontSize + 1)}
                disabled={fontSize >= FONT_SIZE_MAX}
                className="no-drag flex h-7 w-7 items-center justify-center rounded-md border bg-surface text-muted transition-colors hover:bg-bg hover:text-text disabled:opacity-40 disabled:hover:bg-surface"
                title={`Larger (max ${FONT_SIZE_MAX}px)`}
              >
                <Plus size={12} />
              </button>
              <span className="ml-1 w-9 text-right text-[11.5px] font-medium tabular-nums text-text">
                {fontSize}px
              </span>
            </div>
          </div>

          <div className="px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-subtle">
              Body font
            </div>
            <ul
              ref={fontListRef}
              onKeyDown={onFontListKey}
              className="mt-2 max-h-72 overflow-y-auto pr-0.5"
            >
              {BODY_FONTS.map((f) => {
                const active = font === f.id;
                return (
                  <li key={f.id}>
                    <button
                      data-font-id={f.id}
                      onClick={() => onFontChange(f.id)}
                      className={`no-drag flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
                        active
                          ? "bg-accent-soft"
                          : "hover:bg-surface"
                      }`}
                    >
                      <span className="flex flex-col min-w-0">
                        <span
                          className="block truncate text-[14px] text-text"
                          style={{ fontFamily: f.stack }}
                        >
                          {f.label}
                        </span>
                        <span className="block truncate text-[11px] text-subtle">
                          {f.flavor}
                        </span>
                      </span>
                      {active && (
                        <span className="text-[10.5px] font-medium uppercase tracking-wider text-accent">
                          On
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        </>,
        document.body
      )}
    </div>
  );
}
