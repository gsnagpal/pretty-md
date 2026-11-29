import { useEffect, useRef, useState } from "react";
import { slashController, type SlashState } from "../lib/slashController";

export function SlashMenu() {
  const [state, setState] = useState<SlashState>(slashController.state);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return slashController.subscribe(setState);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current.querySelector<HTMLElement>(
      `[data-slash-index="${state.index}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [state.index, state.open]);

  if (!state.open || !state.rect) return null;

  const menuWidth = Math.min(320, window.innerWidth - 16);
  const spaceAbove = state.rect.top - 16;
  const spaceBelow = window.innerHeight - state.rect.bottom - 16;
  const placeAbove = spaceBelow < 360 && spaceAbove > spaceBelow;
  const maxHeight = Math.min(360, Math.max(0, placeAbove ? spaceAbove : spaceBelow));
  const left = Math.max(8, Math.min(state.rect.left, window.innerWidth - menuWidth - 8));

  // Group items by category for visual hierarchy
  const groups: Record<string, typeof state.items> = {};
  state.items.forEach((it) => {
    if (!groups[it.category]) groups[it.category] = [];
    groups[it.category].push(it);
  });

  let renderedIndex = -1;

  return (
    <div
      ref={containerRef}
      className="fixed z-50 overflow-y-auto rounded-xl border bg-elevated shadow-pop animate-scale-in"
      style={{
        left,
        width: menuWidth,
        maxHeight,
        ...(placeAbove
          ? { bottom: window.innerHeight - state.rect.top + 8 }
          : { top: state.rect.bottom + 8 }),
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {state.items.length === 0 ? (
        <div className="p-4 text-sm text-muted">No matches</div>
      ) : (
        <div className="p-1.5">
          {Object.entries(groups).map(([category, items]) => (
            <div key={category}>
              <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-subtle">
                {category}
              </div>
              {items.map((item) => {
                renderedIndex += 1;
                const idx = renderedIndex;
                const active = idx === state.index;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    data-slash-index={idx}
                    onMouseEnter={() => slashController.setIndex(idx)}
                    onClick={() => slashController.pickCurrent()}
                    className={`group flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors ${
                      active
                        ? "bg-accent-soft text-text"
                        : "hover:bg-surface text-text"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                        active ? "border-accent/40 bg-bg" : "bg-surface"
                      }`}
                    >
                      <Icon
                        size={16}
                        className={active ? "text-accent" : "text-muted"}
                      />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13.5px] font-medium truncate">
                        {item.title}
                      </span>
                      <span className="block text-[11.5px] text-muted truncate">
                        {item.description}
                      </span>
                    </span>
                    {item.shortcut && (
                      <span className="font-mono text-[10.5px] text-subtle">
                        {item.shortcut}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
