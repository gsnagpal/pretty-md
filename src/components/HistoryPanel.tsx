import { desktop } from "../lib/platform";
import { useEffect, useState } from "react";
import { X, History, RotateCcw, FileText } from "lucide-react";

interface HistoryItem {
  path: string;
  name: string;
  mtime: number;
  size: number;
}

interface HistoryPanelProps {
  open: boolean;
  filePath: string | null;
  currentMarkdown: string;
  onClose: () => void;
  onRevert: (md: string) => void;
}

function formatDate(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  if (sameDay) return `Today, ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return `Yesterday, ${time}`;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function HistoryPanel({
  open,
  filePath,
  currentMarkdown,
  onClose,
  onRevert,
}: HistoryPanelProps) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [selected, setSelected] = useState<HistoryItem | null>(null);
  const [preview, setPreview] = useState<{ path: string; content: string | null } | null>(null);
  const previewContent = preview?.path === selected?.path ? preview?.content : undefined;
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!desktop || !open || !filePath) return;
    let cancelled = false;
    setLoading(true);
    setSelected(null);
    setPreview(null);
    desktop.historyList(filePath).then((list) => {
      if (cancelled) return;
      setItems(list);
      setSelected(list[0] ?? null);
    }).catch(console.error).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [open, filePath]);

  useEffect(() => {
    if (!desktop || !selected) return;
    let cancelled = false;
    desktop.historyRead(selected.path).then((content) => {
      if (!cancelled) setPreview({ path: selected.path, content });
    }).catch((error) => {
      console.error(error);
      if (!cancelled) setPreview({ path: selected.path, content: null });
    });
    return () => { cancelled = true; };
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/30 animate-fade-in"
        onClick={onClose}
      />
      <div className="fixed inset-x-4 inset-y-8 z-50 mx-auto flex max-w-[1080px] flex-col overflow-hidden rounded-2xl border bg-surface shadow-pop animate-scale-in">
        <header className="flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History size={15} className="text-accent" />
            <h2 className="text-[14px] font-semibold tracking-tight text-text">
              Version history
            </h2>
            {filePath && (
              <span className="ml-2 text-[11.5px] text-subtle truncate max-w-[420px]">
                {filePath}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-muted transition-colors hover:bg-elevated hover:text-text"
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </header>

        <div className="flex flex-1 overflow-hidden">
          <aside className="w-72 shrink-0 overflow-y-auto border-r bg-bg/40">
            {loading ? (
              <div className="p-4 text-[12px] text-subtle">Loading…</div>
            ) : items.length === 0 ? (
              <div className="p-4 text-[12px] text-subtle">
                No snapshots yet. Saving the file creates one automatically.
              </div>
            ) : (
              <ul>
                {items.map((it) => {
                  const active = selected?.path === it.path;
                  return (
                    <li key={it.path}>
                      <button
                        onClick={() => setSelected(it)}
                        className={`flex w-full items-center gap-2 border-b px-4 py-3 text-left transition-colors ${
                          active
                            ? "bg-accent-soft/60 text-text"
                            : "hover:bg-elevated"
                        }`}
                      >
                        <FileText
                          size={13}
                          className={
                            active ? "text-accent" : "text-subtle shrink-0"
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12.5px] font-medium text-text">
                            {formatDate(it.mtime)}
                          </span>
                          <span className="block text-[11px] text-subtle">
                            {(it.size / 1024).toFixed(1)} KB
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <main className="flex flex-1 flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b px-5 py-2.5">
              <span className="text-[11.5px] uppercase tracking-wider text-subtle">
                Preview
              </span>
              {selected && (
                <button
                  onClick={() => {
                    if (typeof previewContent === "string") onRevert(previewContent);
                  }}
                  disabled={typeof previewContent !== "string" || previewContent === currentMarkdown}
                  className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  <RotateCcw size={12} />
                  Restore this version
                </button>
              )}
            </div>
            <pre className="flex-1 overflow-auto px-6 py-5 font-mono text-[12.5px] leading-relaxed text-text whitespace-pre-wrap">
              {!selected ? "Select a snapshot to preview."
                : previewContent === null ? "Could not read this snapshot."
                  : previewContent ?? "Loading snapshot…"}
            </pre>
          </main>
        </div>
      </div>
    </>
  );
}
