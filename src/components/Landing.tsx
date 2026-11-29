import { useEffect, useState, type ReactNode } from "react";
import {
  FileText,
  FolderOpen,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  X,
} from "lucide-react";
import { desktop, isMac } from "../lib/platform";
import type { ThemeMode } from "../types";

interface LandingProps {
  onOpenPath: (path: string) => void;
  onBrowse: () => void;
  onNewFile: () => void;
  onOpenSample: () => void;
  browserDrafts?: ReactNode;
  theme: ThemeMode;
  onCycleTheme: () => void;
  isDragging: boolean;
}

export function Landing({
  onOpenPath,
  onBrowse,
  onNewFile,
  onOpenSample,
  browserDrafts,
  theme,
  onCycleTheme,
  isDragging,
}: LandingProps) {
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    desktop?.recentList().then(setRecent).catch(console.error);
  }, []);

  async function clear() {
    if (desktop) setRecent(await desktop.recentClear());
  }

  async function remove(p: string) {
    if (desktop) setRecent(await desktop.recentRemove(p));
  }

  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  return (
    <div className="relative h-full w-full overflow-y-auto">
      <div className="drag-region sticky inset-x-0 top-0 z-0 h-9" />

      <button
        onClick={onCycleTheme}
        className="no-drag fixed right-4 top-2.5 z-20 flex items-center gap-1.5 rounded-md border bg-surface/60 px-2.5 py-1 text-[11.5px] text-muted backdrop-blur transition-colors hover:bg-elevated hover:text-text"
        title={`Theme: ${theme}`}
      >
        <ThemeIcon size={13} />
        <span className="capitalize">{theme}</span>
      </button>

      <div className="flex min-h-full w-full flex-col items-center justify-center px-8 py-12">
        <div className="mb-7 flex items-center gap-2 text-muted">
          <Sparkles size={16} className="text-accent" />
          <span className="text-[12.5px] font-medium tracking-wide uppercase">
            Pretty MD
          </span>
        </div>

        <h1 className="prettymd-welcome-title font-serif text-center text-4xl font-semibold tracking-tight text-text">
          A clean place to write.
        </h1>
        <p className="mt-3 text-center text-[14.5px] text-muted max-w-[460px]">
          Write and edit Markdown in a visual editor or work directly with the source.
        </p>

        <div
          className={`mt-10 w-full max-w-[520px] rounded-2xl border-2 border-dashed transition-colors ${
            isDragging
              ? "border-accent bg-accent-soft/40"
              : "border-border bg-surface/50 hover:bg-surface"
          }`}
        >
          <div className="flex flex-col items-center justify-center px-8 py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <FileText size={22} />
            </div>
            <p className="text-[14.5px] font-medium text-text">
              Drop a .md file here
            </p>
            <p className="mt-1 text-[12.5px] text-muted">
              or pick one with the button below
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={onBrowse}
                className="flex items-center gap-2 rounded-lg bg-text px-3.5 py-2 text-[13px] font-medium text-bg transition-opacity hover:opacity-90"
              >
                <FolderOpen size={14} />
                Open file
              </button>
              <button
                onClick={onNewFile}
                className="rounded-lg border bg-surface px-3.5 py-2 text-[13px] font-medium text-text transition-colors hover:bg-elevated"
              >
                New file
              </button>
            </div>
            <button
              onClick={onOpenSample}
              className="mt-4 rounded px-1 py-0.5 text-[13px] text-accent underline-offset-4 hover:underline"
            >
              Try a sample
            </button>
          </div>
        </div>

        {recent.length > 0 && (
          <div className="mt-10 w-full max-w-[520px]">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-subtle">
                Recent
              </span>
              <button
                onClick={clear}
                className="text-[11px] text-subtle hover:text-text"
              >
                Clear
              </button>
            </div>
            <ul className="overflow-hidden rounded-xl border bg-surface/50">
              {recent.map((p) => {
                const name = p.split(/[/\\]/).pop() ?? p;
                return (
                  <li
                    key={p}
                    className="group flex items-center justify-between gap-2 border-b last:border-b-0"
                  >
                    <button
                      onClick={() => onOpenPath(p)}
                      className="flex flex-1 items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-elevated"
                      title={p}
                    >
                      <FileText size={14} className="text-subtle" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-text">
                          {name}
                        </span>
                        <span className="block truncate text-[11.5px] text-subtle">
                          {p}
                        </span>
                      </span>
                    </button>
                    <button
                      onClick={() => remove(p)}
                      className="mr-2 rounded p-1 text-subtle opacity-0 transition-opacity hover:bg-bg hover:text-text group-hover:opacity-100"
                      title="Remove from recent"
                    >
                      <X size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {desktop ? (
        <div className="mt-10 text-[11.5px] text-subtle">
          <kbd className="rounded border bg-surface px-1.5 py-0.5 font-mono text-[10.5px]">
            {isMac ? "⌘" : "Ctrl"}
          </kbd>
          <span className="mx-1">+</span>
          <kbd className="rounded border bg-surface px-1.5 py-0.5 font-mono text-[10.5px]">
            O
          </kbd>
          <span className="mx-2">to open</span>
          <span className="mx-1">·</span>
          <kbd className="rounded border bg-surface px-1.5 py-0.5 font-mono text-[10.5px]">
            {isMac ? "⌘" : "Ctrl"}
          </kbd>
          <span className="mx-1">+</span>
          <kbd className="rounded border bg-surface px-1.5 py-0.5 font-mono text-[10.5px]">
            N
          </kbd>
          <span className="mx-2">for new</span>
        </div>
        ) : (
          <div className="mt-8 w-full max-w-[520px] rounded-xl border bg-surface/50 px-4 py-3.5">
            {browserDrafts}
          </div>
        )}
      </div>
    </div>
  );
}
