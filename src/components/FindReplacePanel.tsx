import { useEffect, useRef, useState } from "react";
import {
  CaseSensitive,
  ChevronDown,
  ChevronUp,
  Replace,
  Search,
  X,
} from "lucide-react";
import type { FindOptions, FindResult } from "./Editor";

interface FindReplacePanelProps {
  open: boolean;
  activeKey: string | null;
  onClose: () => void;
  onFind: (
    query: string,
    direction?: -1 | 0 | 1,
    options?: FindOptions
  ) => FindResult;
  onReplaceCurrent: (
    query: string,
    replacement: string,
    options?: FindOptions
  ) => FindResult;
  onReplaceAll: (
    query: string,
    replacement: string,
    options?: FindOptions
  ) => number;
  onClear: () => void;
}

const EMPTY_RESULT: FindResult = { current: 0, total: 0 };

export function FindReplacePanel({
  open,
  activeKey,
  onClose,
  onFind,
  onReplaceCurrent,
  onReplaceAll,
  onClear,
}: FindReplacePanelProps) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<FindResult>(EMPTY_RESULT);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const options: FindOptions = { caseSensitive };

  useEffect(() => {
    if (!open) {
      onClear();
      return;
    }
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  }, [onClear, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.key.toLowerCase() !== "f") return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setResult(onFind(query, 0, options));
  }, [activeKey, caseSensitive, onFind, open, query]);

  if (!open) return null;

  const findNext = (direction: -1 | 1) => {
    setResult(onFind(query, direction, options));
  };

  const replaceCurrent = () => {
    setResult(onReplaceCurrent(query, replacement, options));
  };

  const replaceAll = () => {
    if (!query || result.total === 0) return;
    const count = onReplaceAll(query, replacement, options);
    setResult(onFind(query, 0, options));
    if (count > 0) inputRef.current?.focus();
  };

  return (
    <div className="no-drag fixed right-3 top-12 z-40 w-[min(520px,calc(100vw-24px))] rounded-lg border bg-surface shadow-pop">
      <div className="flex items-center gap-1.5 border-b px-2 py-2">
        <Search size={14} className="ml-1 shrink-0 text-subtle" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              findNext(event.shiftKey ? -1 : 1);
            } else if (event.key === "Escape") {
              event.preventDefault();
              onClose();
            }
          }}
          placeholder="Find"
          className="h-8 min-w-0 flex-1 rounded-md bg-bg px-2 text-[13px] text-text outline-none placeholder:text-subtle focus:ring-1 focus:ring-accent/50"
        />
        <span className="w-16 shrink-0 text-center text-[11.5px] tabular-nums text-subtle">
          {query ? `${result.current}/${result.total}` : "0/0"}
        </span>
        <button
          type="button"
          onClick={() => findNext(-1)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-text disabled:opacity-40"
          disabled={!query || result.total === 0}
          title="Previous"
        >
          <ChevronUp size={15} />
        </button>
        <button
          type="button"
          onClick={() => findNext(1)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-text disabled:opacity-40"
          disabled={!query || result.total === 0}
          title="Next"
        >
          <ChevronDown size={15} />
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !caseSensitive;
            setCaseSensitive(next);
          }}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors ${
            caseSensitive
              ? "bg-accent-soft text-accent"
              : "text-muted hover:bg-elevated hover:text-text"
          }`}
          title="Match case"
        >
          <CaseSensitive size={15} />
        </button>
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors ${
            expanded
              ? "bg-accent-soft text-accent"
              : "text-muted hover:bg-elevated hover:text-text"
          }`}
          title="Replace"
        >
          <Replace size={14} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-text"
          title="Close"
        >
          <X size={15} />
        </button>
      </div>

      {expanded && (
        <div className="flex items-center gap-1.5 px-2 py-2">
          <Replace size={14} className="ml-1 shrink-0 text-subtle" />
          <input
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              }
            }}
            placeholder="Replace"
            className="h-8 min-w-0 flex-1 rounded-md bg-bg px-2 text-[13px] text-text outline-none placeholder:text-subtle focus:ring-1 focus:ring-accent/50"
          />
          <button
            type="button"
            onClick={replaceCurrent}
            className="h-8 shrink-0 rounded-md border bg-surface px-2.5 text-[12px] font-medium text-text transition-colors hover:bg-elevated disabled:opacity-40"
            disabled={!query || result.total === 0}
          >
            Replace
          </button>
          <button
            type="button"
            onClick={replaceAll}
            className="h-8 shrink-0 rounded-md bg-text px-2.5 text-[12px] font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-40"
            disabled={!query || result.total === 0}
          >
            All
          </button>
        </div>
      )}
    </div>
  );
}
