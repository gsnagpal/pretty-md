import type { Editor, Range } from "@tiptap/react";
import { filterSlashItems, SLASH_ITEMS, type SlashItem } from "./slashCommands";

export interface SlashState {
  open: boolean;
  query: string;
  items: SlashItem[];
  index: number;
  rect: { top: number; left: number; bottom: number } | null;
  editor: Editor | null;
  range: Range | null;
}

type Listener = (state: SlashState) => void;

class SlashController {
  state: SlashState = {
    open: false,
    query: "",
    items: SLASH_ITEMS,
    index: 0,
    rect: null,
    editor: null,
    range: null,
  };
  private listeners = new Set<Listener>();

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    l(this.state);
    return () => {
      this.listeners.delete(l);
    };
  }

  private set(patch: Partial<SlashState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  start(editor: Editor, range: Range, rect: SlashState["rect"], query: string) {
    const items = filterSlashItems(query);
    this.set({
      open: true,
      query,
      items,
      index: 0,
      rect,
      editor,
      range,
    });
  }

  update(range: Range, rect: SlashState["rect"], query: string) {
    const items = filterSlashItems(query);
    const index = Math.min(this.state.index, Math.max(0, items.length - 1));
    this.set({ open: true, query, items, index, rect, range });
  }

  close() {
    if (!this.state.open) return;
    this.set({ open: false, items: SLASH_ITEMS, index: 0, query: "" });
  }

  move(delta: number) {
    if (!this.state.open || this.state.items.length === 0) return false;
    const len = this.state.items.length;
    const index = (this.state.index + delta + len) % len;
    this.set({ index });
    return true;
  }

  setIndex(i: number) {
    if (!this.state.open) return;
    this.set({ index: i });
  }

  pickCurrent(): boolean {
    const { editor, range, items, index } = this.state;
    if (!editor || !items[index]) return false;
    const item = items[index];
    item.exec(editor, range ?? undefined);
    this.close();
    return true;
  }
}

export const slashController = new SlashController();
