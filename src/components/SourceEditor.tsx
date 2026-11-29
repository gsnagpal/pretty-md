import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import CodeMirror, {
  type ReactCodeMirrorRef,
  type ViewUpdate,
} from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

export interface SourceEditorHandle {
  focus: () => void;
  focusLine: (line: number) => void;
  isFocused: () => boolean;
}

interface SourceEditorProps {
  markdown: string;
  onChange: (markdown: string) => void;
  autoFocus?: boolean;
}

const prettyMdTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "rgb(var(--bg))",
    color: "rgb(var(--text))",
    fontSize: "14px",
  },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily:
      '"JetBrains Mono Variable", "SFMono-Regular", Consolas, "Liberation Mono", monospace',
    lineHeight: "1.65",
  },
  ".cm-content": {
    minHeight: "100%",
    padding: "1.5rem 1.25rem 5rem",
    caretColor: "rgb(var(--accent))",
  },
  ".cm-line": {
    padding: "0 0.4rem",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "rgb(var(--accent))",
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": {
    backgroundColor: "rgb(var(--accent) / 0.3) !important",
  },
  ".cm-activeLine": {
    backgroundColor: "rgb(var(--accent) / 0.055)",
  },
  ".cm-gutters": {
    backgroundColor: "rgb(var(--surface))",
    color: "rgb(var(--subtle))",
    borderRight: "1px solid rgb(var(--border))",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "rgb(var(--accent) / 0.09)",
    color: "rgb(var(--muted))",
  },
  ".cm-foldPlaceholder": {
    backgroundColor: "rgb(var(--elevated))",
    borderColor: "rgb(var(--border))",
    color: "rgb(var(--muted))",
  },
  "&.cm-focused": {
    outline: "none",
  },
});

const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading, color: "rgb(var(--accent))", fontWeight: "700" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: [tags.link, tags.url], color: "rgb(var(--accent))" },
  { tag: tags.quote, color: "rgb(var(--muted))", fontStyle: "italic" },
  {
    tag: [tags.monospace, tags.processingInstruction],
    color: "rgb(var(--text))",
  },
  { tag: tags.meta, color: "rgb(var(--subtle))" },
  { tag: tags.contentSeparator, color: "rgb(var(--subtle))" },
]);

export const SourceEditor = forwardRef<
  SourceEditorHandle,
  SourceEditorProps
>(function SourceEditor({ markdown: value, onChange, autoFocus = false }, ref) {
  const codeMirrorRef = useRef<ReactCodeMirrorRef | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const extensions = useMemo(
    () => [
      markdown(),
      EditorView.lineWrapping,
      prettyMdTheme,
      syntaxHighlighting(markdownHighlight),
    ],
    []
  );

  useImperativeHandle(
    ref,
    () => ({
      focus: () => codeMirrorRef.current?.view?.focus(),
      focusLine: (lineNumber) => {
        const view = codeMirrorRef.current?.view;
        if (!view) return;
        const safeLine = Math.max(1, Math.min(lineNumber, view.state.doc.lines));
        const line = view.state.doc.line(safeLine);
        view.dispatch({
          selection: { anchor: line.from },
          effects: EditorView.scrollIntoView(line.from, { y: "start" }),
        });
        view.focus();
      },
      isFocused: () => codeMirrorRef.current?.view?.hasFocus ?? false,
    }),
    []
  );

  const handleChange = (next: string, update: ViewUpdate) => {
    if (!update.docChanged) return;
    onChangeRef.current(next);
  };

  return (
    <CodeMirror
      ref={codeMirrorRef}
      value={value}
      height="100%"
      width="100%"
      theme="none"
      autoFocus={autoFocus}
      extensions={extensions}
      basicSetup={{
        lineNumbers: true,
        highlightActiveLineGutter: true,
        highlightSpecialChars: true,
        history: true,
        foldGutter: true,
        drawSelection: true,
        dropCursor: true,
        allowMultipleSelections: true,
        indentOnInput: true,
        bracketMatching: true,
        closeBrackets: true,
        autocompletion: false,
        rectangularSelection: true,
        crosshairCursor: false,
        highlightActiveLine: true,
        highlightSelectionMatches: true,
        closeBracketsKeymap: true,
        defaultKeymap: true,
        searchKeymap: true,
        historyKeymap: true,
        foldKeymap: true,
        completionKeymap: false,
        lintKeymap: false,
      }}
      indentWithTab
      onChange={handleChange}
      aria-label="Markdown source"
      className="prettymd-source-editor h-full"
    />
  );
});
