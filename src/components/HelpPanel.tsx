import { useEffect, useMemo, useState } from "react";
import { X, Search, Keyboard, Slash } from "lucide-react";
import { filterSlashItems } from "../lib/slashCommands";
import { desktop } from "../lib/platform";

interface HelpPanelProps {
  open: boolean;
  onClose: () => void;
}

const KEYBOARD_SHORTCUTS: { keys: string; description: string; desktopOnly?: boolean }[] = [
  { keys: "Cmd/Ctrl + S", description: desktop ? "Save now" : "Download Markdown" },
  { keys: "Cmd/Ctrl + Shift + S", description: "Save As", desktopOnly: true },
  { keys: "Cmd/Ctrl + O", description: "Open file", desktopOnly: true },
  { keys: "Cmd/Ctrl + N", description: "New tab", desktopOnly: true },
  { keys: "Cmd/Ctrl + W", description: "Close current tab", desktopOnly: true },
  { keys: "Cmd+Option / Ctrl+Alt + ←/→", description: "Switch tabs" },
  { keys: "Cmd/Ctrl + F", description: "Find and replace" },
  {
    keys: "Cmd/Ctrl + Shift + M",
    description: "Cycle Visual / Source / Split view",
  },
  { keys: "Cmd/Ctrl + /", description: "Toggle this cheatsheet" },
  { keys: "Cmd/Ctrl + Shift + H", description: "Version history", desktopOnly: true },
  { keys: "Cmd/Ctrl + Shift + T", description: "Cycle theme", desktopOnly: true },
  { keys: "Cmd/Ctrl + B", description: "Bold" },
  { keys: "Cmd/Ctrl + I", description: "Italic" },
  { keys: "Cmd/Ctrl + U", description: "Underline" },
  { keys: "Cmd/Ctrl + E", description: "Inline code" },
  { keys: "Cmd/Ctrl + Shift + 7", description: "Numbered list" },
  { keys: "Cmd/Ctrl + Shift + 8", description: "Bulleted list" },
  { keys: "Cmd/Ctrl + Shift + 9", description: "To-do list" },
  { keys: "Cmd/Ctrl + Shift + X", description: "Strikethrough" },
];

export function HelpPanel({ open, onClose }: HelpPanelProps) {
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const filteredCommands = useMemo(() => filterSlashItems(q), [q]);

  const filteredShortcuts = useMemo(() => {
    const query = q.trim().toLowerCase();
    return KEYBOARD_SHORTCUTS.filter((shortcut) =>
      (desktop || !shortcut.desktopOnly) &&
      (shortcut.description.toLowerCase().includes(query) || shortcut.keys.toLowerCase().includes(query))
    );
  }, [q]);

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/30 animate-fade-in"
        onClick={onClose}
      />
      <aside className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[480px] flex-col border-l bg-surface shadow-pop animate-slide-in-right">
        <header className="flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Slash size={15} className="text-accent" />
            <h2 className="text-[14px] font-semibold tracking-tight text-text">
              Cheatsheet
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-muted transition-colors hover:bg-elevated hover:text-text"
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </header>

        <div className="border-b px-5 py-3">
          <div className="relative">
            <Search
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle"
            />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search commands & shortcuts…"
              className="w-full rounded-lg border bg-bg py-2 pl-9 pr-3 text-[13px] text-text outline-none placeholder:text-subtle focus:border-accent/60"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <section>
            <div className="mb-2 flex items-center gap-2 text-subtle">
              <Slash size={11} />
              <h3 className="text-[10.5px] font-semibold uppercase tracking-wider">
                Slash commands
              </h3>
            </div>
            <ul className="space-y-1.5">
              {filteredCommands.map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <li
                    key={cmd.id}
                    className="rounded-lg border bg-bg/60 px-3 py-2.5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-surface text-muted">
                        <Icon size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-medium text-text">
                            {cmd.title}
                          </span>
                          <span className="font-mono text-[10.5px] text-subtle">
                            /{cmd.id}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          {cmd.description}
                        </p>
                        <pre className="mt-2 overflow-x-auto rounded-md bg-elevated px-2.5 py-1.5 font-mono text-[11.5px] leading-relaxed text-text">
                          {cmd.sample}
                        </pre>
                      </div>
                    </div>
                  </li>
                );
              })}
              {filteredCommands.length === 0 && (
                <li className="text-[12px] text-subtle">No matches</li>
              )}
            </ul>
          </section>

          <section className="mt-8">
            <div className="mb-2 flex items-center gap-2 text-subtle">
              <Keyboard size={12} />
              <h3 className="text-[10.5px] font-semibold uppercase tracking-wider">
                Keyboard shortcuts
              </h3>
            </div>
            <ul className="space-y-1">
              {filteredShortcuts.map((k) => (
                <li
                  key={k.keys}
                  className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-[12.5px] hover:bg-elevated"
                >
                  <span className="text-text">{k.description}</span>
                  <span className="font-mono text-[11px] text-muted">
                    {k.keys}
                  </span>
                </li>
              ))}
              {filteredShortcuts.length === 0 && (
                <li className="text-[12px] text-subtle">No matches</li>
              )}
            </ul>
          </section>

          <section className="mt-8">
            <div className="mb-2 text-subtle">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-wider">
                Markdown shortcuts
              </h3>
            </div>
            <ul className="space-y-1 text-[12.5px]">
              {[
                ["# ", "Heading 1"],
                ["## ", "Heading 2"],
                ["### ", "Heading 3"],
                ["#### ", "Heading 4"],
                ["##### ", "Heading 5"],
                ["###### ", "Heading 6"],
                ["- ", "Bullet list"],
                ["1. ", "Numbered list"],
                ["[ ] ", "To-do list"],
                ["> ", "Quote"],
                ["``` ", "Code block"],
                ["---", "Divider"],
                ["**bold**", "Bold"],
                ["*italic*", "Italic"],
                ["==marked==", "Highlight"],
                ["~~strike~~", "Strikethrough"],
                ["`code`", "Inline code"],
                ["![[notes.md]]", "Embed Markdown file"],
                ["<details>", "Collapsible section"],
              ].filter(([trigger]) => desktop || !trigger.startsWith("![[")).map(([trigger, label]) => (
                <li
                  key={label}
                  className="flex items-center justify-between rounded-md px-2.5 py-1.5 hover:bg-elevated"
                >
                  <span className="text-text">{label}</span>
                  <span className="font-mono text-[11px] text-muted">
                    {trigger}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </aside>
    </>
  );
}
