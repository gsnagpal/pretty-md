import { desktop } from "../lib/platform";
import { useEditor, EditorContent } from "@tiptap/react";
import { useImperativeHandle, forwardRef, useRef } from "react";
import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as ProseMirrorNode, Fragment } from "@tiptap/pm/model";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import Highlight from "@tiptap/extension-highlight";
import Strike from "@tiptap/extension-strike";
import Underline from "@tiptap/extension-underline";
import Typography from "@tiptap/extension-typography";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { Markdown } from "tiptap-markdown";
import { common, createLowlight } from "lowlight";
import { SlashCommands } from "../lib/slashExtension";
import { MarkdownPasteFix } from "../lib/markdownPasteFix";
import {
  SanitizeMarkdownHtml,
  Details,
  Frontmatter,
  LocalImage,
  MarkdownEmbed,
  Summary,
} from "../lib/markdownExtensions";

const lowlight = createLowlight(common);

const StrikeWithShortcut = Strike.extend({
  addKeyboardShortcuts() {
    return { "Mod-Shift-x": () => this.editor.commands.toggleStrike() };
  },
});
const findPluginKey = new PluginKey<DecorationSet>("prettymd-find");

// tiptap-markdown's copy serializer emits "[table]" (and similar "[node]"
// placeholders) when a copied slice isn't a clean markdown table — e.g. a
// cell selection or partial table copy. Detect that and fall back to readable
// plain text so the clipboard never gets the literal placeholder.
const HTML_PLACEHOLDER_RE =
  /\[(table|tableRow|tableCell|tableHeader|markdownHTMLNode)\]/;

function sliceToPlainText(slice: { content: Fragment }): string {
  const parts: string[] = [];
  slice.content.forEach((node) => {
    if (node.type.name === "table") {
      const rows: string[] = [];
      node.forEach((row) => {
        const cells: string[] = [];
        row.forEach((cell) => cells.push(cell.textContent.trim()));
        rows.push(cells.join("\t"));
      });
      parts.push(rows.join("\n"));
    } else {
      parts.push(node.textBetween(0, node.content.size, "\n\n", "\n"));
    }
  });
  return parts.join("\n\n");
}

const FindHighlight = Extension.create({
  name: "findHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: findPluginKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, value) {
            const next = tr.getMeta(findPluginKey);
            if (next) return next;
            return value.map(tr.mapping, tr.doc);
          },
        },
        props: {
          decorations(state) {
            return findPluginKey.getState(state);
          },
        },
      }),
    ];
  },
});

interface FindMatch {
  from: number;
  to: number;
}

export interface FindResult {
  current: number;
  total: number;
}

export interface FindOptions {
  caseSensitive?: boolean;
}

declare module "@tiptap/core" {
  interface Storage {
    markdown: {
      getMarkdown(): string;
      serializer: { serialize(content: Fragment | ProseMirrorNode): string };
    };
  }
}

export interface EditorHandle {
  getMarkdown: () => string;
  setMarkdown: (md: string) => void;
  isEmpty: () => boolean;
  /** Focus the editor and place cursor at the end. */
  focus: () => void;
  /** Focus the editor restoring the last selection (or end if never focused). */
  focusRestore: () => void;
  /** Whether the editor's contentEditable currently has focus. */
  isFocused: () => boolean;
  find: (
    query: string,
    direction?: -1 | 0 | 1,
    options?: FindOptions
  ) => FindResult;
  replaceCurrent: (
    query: string,
    replacement: string,
    options?: FindOptions
  ) => FindResult;
  replaceAll: (
    query: string,
    replacement: string,
    options?: FindOptions
  ) => number;
  clearFind: () => void;
  focusHeading: (index: number) => void;
}

export interface EditorProps {
  initialMarkdown: string;
  filePath: string | null;
  onChange?: (md: string) => void;
  onOpenPath?: (path: string) => void;
  /** changeKey forces a fresh mount (used after reverting from history) */
  changeKey?: string;
}

export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(
  { initialMarkdown, filePath, onChange, onOpenPath },
  ref
) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const findStateRef = useRef<{
    query: string;
    caseSensitive: boolean;
    matches: FindMatch[];
    activeIndex: number;
  }>({
    query: "",
    caseSensitive: false,
    matches: [],
    activeIndex: -1,
  });

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
        underline: false,
        strike: false,
        codeBlock: false, // we use lowlight version
        heading: { levels: [1, 2, 3, 4, 5, 6] },
      }),
      Underline,
      StrikeWithShortcut,
      Highlight.configure({ multicolor: false }),
      Typography,
      Link.configure({
        openOnClick: false,
        autolink: true,
        protocols: ["http", "https", "mailto"],
        HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
      }),
      LocalImage.configure({
        inline: false,
        allowBase64: true,
        filePath,
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      CodeBlockLowlight.configure({ lowlight }),
      Details,
      Summary,
      Frontmatter,
      MarkdownEmbed.configure({ filePath }),
      Placeholder.configure({
        placeholder: ({ node }) => {
          if (node.type.name === "heading") return "Heading";
          return "Type / for commands, or just start writing…";
        },
        showOnlyCurrent: true,
      }),
      Markdown.configure({
        html: true,
        tightLists: true,
        bulletListMarker: "-",
        linkify: true,
        breaks: false,
        transformPastedText: true,
        transformCopiedText: true,
      }),
      SanitizeMarkdownHtml,
      MarkdownPasteFix,
      SlashCommands,
      FindHighlight,
    ],
    content: initialMarkdown || "",
    editorProps: {
      attributes: {
        class: "editor-prose focus:outline-none",
        spellcheck: "true",
      },
      // Cmd/Ctrl+click a link to open it in the default browser. (Plain click
      // keeps placing the cursor so link text stays editable.) window.open
      // is routed to shell.openExternal by setWindowOpenHandler in main.js.
      handleClick: (_view, _pos, event) => {
        const target = event.target as HTMLElement | null;
        const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
        if (anchor && (event.metaKey || event.ctrlKey)) {
          const href = anchor.getAttribute("href");
          if (href && /^(?:https?:|mailto:)/i.test(href)) {
            window.open(href, "_blank", "noopener,noreferrer");
            return true;
          }
          if (href && filePath && desktop) {
            desktop
              .resolveRelativePath(filePath, href)
              .then((resolved) => {
                const localPath = resolved.split("#")[0];
                if (/\.(?:md|markdown|mdx|mdown|mkd)$/i.test(localPath)) {
                  onOpenPath?.(localPath);
                }
              })
              .catch(() => {});
            return true;
          }
        }
        return false;
      },
      handleDOMEvents: {
        mousedown: (view, event) => {
          if (event.button !== 0) return false;
          const target = event.target as HTMLElement | null;
          const summary = target?.closest("summary");
          const details = summary?.parentElement;
          if (
            !(summary instanceof HTMLElement) ||
            !(details instanceof HTMLDetailsElement)
          )
            return false;

          // Resolve the schema node from inside its summary. Handling this on
          // mouse-down makes every rapid press count; consuming the event also
          // prevents double-click text selection and the native focus flash.
          const position = view.posAtDOM(summary, 0);
          const $position = view.state.doc.resolve(position);
          for (let depth = $position.depth; depth > 0; depth -= 1) {
            const node = $position.node(depth);
            if (node.type.name !== "details") continue;
            event.preventDefault();
            event.stopPropagation();

            // Chromium's scroll anchoring can keep the bottom of a disclosure
            // fixed when it expands near the top edge of the viewport. That
            // moves the clicked summary above the viewport by the full height
            // of its newly revealed body. Preserve the summary's screen
            // position across this one DOM-height change instead.
            const scrollContainer = view.dom.closest(
              ".prettymd-visual-pane"
            ) as HTMLElement | null;
            const summaryTop = summary.getBoundingClientRect().top;
            const restoreSummaryPosition = () => {
              if (!scrollContainer || !summary.isConnected) return;
              const delta = summary.getBoundingClientRect().top - summaryTop;
              if (Math.abs(delta) > 0.5) scrollContainer.scrollTop += delta;
            };

            view.dispatch(
              view.state.tr
                .setNodeMarkup($position.before(depth), undefined, {
                  ...node.attrs,
                  open: !node.attrs.open,
                })
                .setMeta("addToHistory", false)
                .setMeta("preventUpdate", true)
            );
            restoreSummaryPosition();
            window.requestAnimationFrame(restoreSummaryPosition);
            return true;
          }
          return false;
        },
        click: (_view, event) => {
          const target = event.target as HTMLElement | null;
          const summary = target?.closest("summary");
          if (!summary || summary.closest(".prettymd-embed-body")) return false;
          event.preventDefault();
          event.stopPropagation();
          return true;
        },
        dblclick: (_view, event) => {
          const target = event.target as HTMLElement | null;
          const summary = target?.closest("summary");
          if (!summary || summary.closest(".prettymd-embed-body")) return false;
          event.preventDefault();
          event.stopPropagation();
          return true;
        },
      },
      // Override tiptap-markdown's copy serializer: serialize to markdown, but
      // if it produced an "[table]"-style placeholder (cell/partial selection
      // that isn't a clean markdown table), fall back to tab-separated text.
      clipboardTextSerializer: (slice): string => {
        if (!editor) return "";
        const md: string = editor.storage.markdown.serializer.serialize(
          slice.content
        );
        if (HTML_PLACEHOLDER_RE.test(md)) {
          return sliceToPlainText(slice);
        }
        return md;
      },
    },
    onUpdate: ({ editor }) => {
      const md = editor.storage.markdown.getMarkdown();
      onChangeRef.current?.(md);
    },
  });

  function collectMatches(query: string, caseSensitive = false): FindMatch[] {
    if (!editor || query.length === 0) return [];
    const needle = caseSensitive ? query : query.toLowerCase();
    const matches: FindMatch[] = [];
    editor.state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return;
      const haystack = caseSensitive ? node.text : node.text.toLowerCase();
      let index = haystack.indexOf(needle);
      while (index !== -1) {
        matches.push({ from: pos + index, to: pos + index + query.length });
        index = haystack.indexOf(needle, index + Math.max(1, query.length));
      }
    });
    return matches;
  }

  function dispatchFindDecorations(matches: FindMatch[], activeIndex: number) {
    if (!editor) return;
    const decorations = DecorationSet.create(
      editor.state.doc,
      matches.map((match, index) =>
        Decoration.inline(match.from, match.to, {
          class:
            index === activeIndex
              ? "prettymd-find-match prettymd-find-active"
              : "prettymd-find-match",
        })
      )
    );
    editor.view.dispatch(
      editor.state.tr.setMeta(findPluginKey, decorations)
    );
  }

  function clearFindDecorations() {
    if (!editor) return;
    editor.view.dispatch(
      editor.state.tr.setMeta(findPluginKey, DecorationSet.empty)
    );
    findStateRef.current = {
      query: "",
      caseSensitive: false,
      matches: [],
      activeIndex: -1,
    };
  }

  function scrollContainer(): HTMLElement | null {
    if (!editor) return null;
    let el = editor.view.dom.parentElement;
    while (el) {
      const style = window.getComputedStyle(el);
      const canScroll =
        /(auto|scroll)/.test(style.overflowY) &&
        el.scrollHeight > el.clientHeight;
      if (canScroll) return el;
      el = el.parentElement;
    }
    return document.scrollingElement instanceof HTMLElement
      ? document.scrollingElement
      : null;
  }

  function scrollRectIntoView(rect: DOMRect, align: "center" | "top") {
    const container = scrollContainer();
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const delta =
      align === "center"
        ? rect.top -
          containerRect.top -
          containerRect.height / 2 +
          rect.height / 2
        : rect.top - containerRect.top - 18;
    container.scrollTop += delta;
  }

  function scrollPosIntoView(pos: number, align: "center" | "top") {
    if (!editor) return;
    window.requestAnimationFrame(() => {
      if (!editor) return;
      const safePos = Math.max(0, Math.min(pos, editor.state.doc.content.size));
      const coords = editor.view.coordsAtPos(safePos);
      scrollRectIntoView(
        new DOMRect(
          coords.left,
          coords.top,
          Math.max(1, coords.right - coords.left),
          Math.max(1, coords.bottom - coords.top)
        ),
        align
      );
    });
  }

  function scrollNodeIntoView(pos: number, align: "center" | "top") {
    if (!editor) return;
    window.requestAnimationFrame(() => {
      if (!editor) return;
      const node = editor.view.nodeDOM(pos);
      if (node instanceof HTMLElement) {
        scrollRectIntoView(node.getBoundingClientRect(), align);
      } else {
        scrollPosIntoView(pos, align);
      }
    });
  }

  function runFind(
    query: string,
    direction: -1 | 0 | 1 = 0,
    options: FindOptions = {}
  ): FindResult {
    if (!editor || query.length === 0) {
      clearFindDecorations();
      return { current: 0, total: 0 };
    }

    const caseSensitive = !!options.caseSensitive;
    const previous = findStateRef.current;
    const matches = collectMatches(query, caseSensitive);
    let activeIndex = -1;

    if (matches.length > 0) {
      const sameSearch =
        previous.query === query &&
        previous.caseSensitive === caseSensitive &&
        previous.matches.length === matches.length;

      if (sameSearch && previous.activeIndex >= 0) {
        activeIndex =
          direction === 0
            ? previous.activeIndex
            : (previous.activeIndex + direction + matches.length) %
              matches.length;
      } else {
        const selectionPos = editor.state.selection.from;
        if (direction < 0) {
          for (let index = matches.length - 1; index >= 0; index -= 1) {
            if (matches[index].from < selectionPos) {
              activeIndex = index;
              break;
            }
          }
          if (activeIndex === -1) activeIndex = matches.length - 1;
        } else {
          activeIndex = matches.findIndex((match) => match.from >= selectionPos);
          if (activeIndex === -1) activeIndex = 0;
        }
      }

      const active = matches[activeIndex];
      editor
        .chain()
        .setTextSelection({ from: active.from, to: active.to })
        .run();
      scrollPosIntoView(active.from, "center");
    }

    findStateRef.current = {
      query,
      caseSensitive,
      matches,
      activeIndex,
    };
    dispatchFindDecorations(matches, activeIndex);
    return {
      current: activeIndex >= 0 ? activeIndex + 1 : 0,
      total: matches.length,
    };
  }

  function replaceCurrentMatch(
    query: string,
    replacement: string,
    options: FindOptions = {}
  ): FindResult {
    if (!editor) return { current: 0, total: 0 };
    const result = runFind(query, 0, options);
    const active = findStateRef.current.matches[findStateRef.current.activeIndex];
    if (!active) return result;

    editor.view.dispatch(
      editor.state.tr
        .insertText(replacement, active.from, active.to)
    );
    editor.commands.focus();

    return runFind(query, 1, options);
  }

  function replaceEveryMatch(
    query: string,
    replacement: string,
    options: FindOptions = {}
  ): number {
    if (!editor || query.length === 0) return 0;
    const matches = collectMatches(query, !!options.caseSensitive);
    if (matches.length === 0) {
      runFind(query, 0, options);
      return 0;
    }

    let tr = editor.state.tr;
    for (const match of [...matches].reverse()) {
      tr = tr.insertText(replacement, match.from, match.to);
    }
    editor.view.dispatch(tr);
    onChangeRef.current?.(editor.storage.markdown.getMarkdown());
    editor.commands.focus();
    runFind(query, 0, options);
    return matches.length;
  }

  function focusHeading(index: number) {
    if (!editor) return;
    let current = -1;
    let targetPos: number | null = null;
    let targetNodePos: number | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name !== "heading") return;
      current += 1;
      if (current === index) {
        targetNodePos = pos;
        targetPos = pos + 1;
        return false;
      }
    });
    if (targetPos === null) return;
    editor
      .chain()
      .setTextSelection(targetPos)
      .focus()
      .run();
    scrollNodeIntoView(targetNodePos ?? targetPos, "top");
  }

  useImperativeHandle(
    ref,
    () => ({
      getMarkdown: () =>
        editor ? editor.storage.markdown.getMarkdown() : "",
      setMarkdown: (md) => {
        if (!editor) return;
        editor.commands.setContent(md, { emitUpdate: false });
      },
      isEmpty: () => (editor ? editor.isEmpty : true),
      focus: () => editor?.commands.focus("end"),
      // No-arg .focus() restores the last selection per TipTap; if the editor
      // has never been focused there's nothing to restore, so default to end.
      focusRestore: () => {
        if (!editor) return;
        if (editor.isFocused) return;
        editor.commands.focus();
      },
      isFocused: () => !!editor?.isFocused,
      find: (query, direction = 0, options = {}) =>
        runFind(query, direction, options),
      replaceCurrent: (query, replacement, options = {}) =>
        replaceCurrentMatch(query, replacement, options),
      replaceAll: (query, replacement, options = {}) =>
        replaceEveryMatch(query, replacement, options),
      clearFind: () => clearFindDecorations(),
      focusHeading: (index) => focusHeading(index),
    }),
    [editor]
  );

  return (
    <div
      className="mx-auto w-full py-12"
      style={{
        maxWidth: "var(--editor-max-width)",
        paddingLeft: "var(--editor-pad-x)",
        paddingRight: "var(--editor-pad-x)",
      }}
    >
      <EditorContent editor={editor} />
    </div>
  );
});
