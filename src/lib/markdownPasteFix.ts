import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { DOMParser } from "@tiptap/pm/model";

// tiptap-markdown's clipboardTextParser parses pasted text with `inline: true`,
// so block-level markdown ("## 16. Failure prevention", "- one\n- two", etc.)
// arrives as a flat span and never becomes a heading/list. This extension
// runs ahead of it and, when the pasted text looks like block markdown, parses
// the same text with block semantics and returns the resulting Slice so the
// editor inserts proper heading/list/quote/etc. nodes.

const BLOCK_PATTERN =
  /(^|\n)\s{0,3}(#{1,6} |[-*+] |\d+\. |> |```|---|===|\| |!\[\[|\{\{(?:embed|include):|<details(?:\s|>))/i;

function elementFromString(s: string): HTMLElement {
  const div = document.createElement("div");
  div.innerHTML = s;
  return div;
}

export const MarkdownPasteFix = Extension.create({
  name: "markdownPasteFix",
  // Higher than tiptap-markdown's default (100) so our clipboardTextParser is
  // consulted first; returning null falls through to the inline parser.
  priority: 200,

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: new PluginKey("markdownPasteFix"),
        props: {
          clipboardTextParser: (text, $context, plain) => {
            if (plain) return null as any;
            // Cheap reject: only handle text that looks block-shaped.
            if (!BLOCK_PATTERN.test(text)) return null as any;
            const md: any = (editor as any).storage?.markdown;
            const parser = md?.parser;
            if (!parser) return null as any;
            try {
              const html = parser.parse(text, { inline: false });
              const dom = elementFromString(html);
              return DOMParser.fromSchema(editor.schema).parseSlice(dom, {
                preserveWhitespace: true,
                context: $context,
              });
            } catch {
              return null as any;
            }
          },
        },
      }),
    ];
  },
});
