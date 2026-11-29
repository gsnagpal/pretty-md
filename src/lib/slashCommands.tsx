import { desktop } from "./platform";
import type { Editor, Range } from "@tiptap/react";
import {
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Text,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Code2,
  Code,
  Minus,
  Table,
  Image as ImageIcon,
  FileImage,
  FileInput,
  PanelTopOpen,
  Link as LinkIcon,
  Highlighter,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  type LucideIcon,
} from "lucide-react";

export interface SlashItem {
  id: string;
  title: string;
  description: string;
  aliases: string[];
  icon: LucideIcon;
  category: "Basic" | "Lists" | "Inline" | "Advanced";
  shortcut?: string;
  /** A small markdown sample shown in the cheatsheet preview */
  sample: string;
  /** Apply the action at the given range (range = the slash trigger to delete) */
  exec: (editor: Editor, range?: Range) => void;
}

function clear(editor: Editor, range?: Range) {
  if (range) editor.chain().focus().deleteRange(range).run();
  else editor.chain().focus().run();
}

function currentFilePath(editor: Editor): string | null {
  const extension = editor.extensionManager.extensions.find(
    (item) => item.name === "markdownEmbed"
  );
  return (extension?.options?.filePath as string | null | undefined) ?? null;
}

// NOTE: order here is the canonical order used for keyboard navigation.
// Items are grouped contiguously by category (Basic → Lists → Advanced → Inline)
// so the visual grouped render in <SlashMenu> matches the index used by arrow keys.
// Don't interleave categories — that desyncs state.index from renderedIndex.
export const SLASH_ITEMS: SlashItem[] = [
  // ── Basic
  {
    id: "h1",
    title: "Heading 1",
    description: "Large section title",
    aliases: ["h1", "heading1", "title", "#"],
    icon: Heading1,
    category: "Basic",
    shortcut: "# ",
    sample: "# Heading 1",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setNode("heading", { level: 1 }).run();
    },
  },
  {
    id: "h2",
    title: "Heading 2",
    description: "Medium section heading",
    aliases: ["h2", "heading2", "##"],
    icon: Heading2,
    category: "Basic",
    shortcut: "## ",
    sample: "## Heading 2",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setNode("heading", { level: 2 }).run();
    },
  },
  {
    id: "h3",
    title: "Heading 3",
    description: "Small section heading",
    aliases: ["h3", "heading3", "###"],
    icon: Heading3,
    category: "Basic",
    shortcut: "### ",
    sample: "### Heading 3",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setNode("heading", { level: 3 }).run();
    },
  },
  {
    id: "h4",
    title: "Heading 4",
    description: "Fourth-level heading",
    aliases: ["h4", "heading4", "####"],
    icon: Heading4,
    category: "Basic",
    shortcut: "#### ",
    sample: "#### Heading 4",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setNode("heading", { level: 4 }).run();
    },
  },
  {
    id: "h5",
    title: "Heading 5",
    description: "Fifth-level heading",
    aliases: ["h5", "heading5", "#####"],
    icon: Heading5,
    category: "Basic",
    shortcut: "##### ",
    sample: "##### Heading 5",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setNode("heading", { level: 5 }).run();
    },
  },
  {
    id: "h6",
    title: "Heading 6",
    description: "Smallest Markdown heading",
    aliases: ["h6", "heading6", "######"],
    icon: Heading6,
    category: "Basic",
    shortcut: "###### ",
    sample: "###### Heading 6",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setNode("heading", { level: 6 }).run();
    },
  },
  {
    id: "paragraph",
    title: "Text",
    description: "Plain paragraph",
    aliases: ["p", "text", "paragraph", "body"],
    icon: Text,
    category: "Basic",
    sample: "Just plain text.",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setParagraph().run();
    },
  },
  {
    id: "quote",
    title: "Quote",
    description: "Pull-out callout",
    aliases: ["quote", "blockquote", ">"],
    icon: Quote,
    category: "Basic",
    shortcut: "> ",
    sample: "> The best way out is always through.",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setBlockquote().run();
    },
  },
  {
    id: "divider",
    title: "Divider",
    description: "Horizontal separator",
    aliases: ["hr", "divider", "rule", "---"],
    icon: Minus,
    category: "Basic",
    shortcut: "---",
    sample: "---",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setHorizontalRule().run();
    },
  },
  // ── Lists
  {
    id: "bullet",
    title: "Bulleted list",
    description: "Quick unordered list",
    aliases: ["bullet", "ul", "list", "-"],
    icon: List,
    category: "Lists",
    shortcut: "- ",
    sample: "- Apples\n- Pears\n- Pomegranates",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleBulletList().run();
    },
  },
  {
    id: "numbered",
    title: "Numbered list",
    description: "Ordered list",
    aliases: ["ol", "ordered", "number", "1."],
    icon: ListOrdered,
    category: "Lists",
    shortcut: "1. ",
    sample: "1. First\n2. Second\n3. Third",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleOrderedList().run();
    },
  },
  {
    id: "todo",
    title: "To-do list",
    description: "Track tasks with checkboxes",
    aliases: ["todo", "task", "checkbox", "[]", "check"],
    icon: ListChecks,
    category: "Lists",
    shortcut: "[ ] ",
    sample: "- [ ] Ship it\n- [x] Sketch idea",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleTaskList().run();
    },
  },
  // ── Advanced
  {
    id: "code",
    title: "Code block",
    description: "Syntax-highlighted code",
    aliases: ["code", "codeblock", "```"],
    icon: Code2,
    category: "Advanced",
    shortcut: "``` ",
    sample: "```ts\nconst hi = 'world';\n```",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().setCodeBlock().run();
    },
  },
  {
    id: "details",
    title: "Collapsible section",
    description: "Expandable details with a summary",
    aliases: ["details", "collapse", "toggle", "summary", "accordion"],
    icon: PanelTopOpen,
    category: "Advanced",
    sample: "<details>\n<summary>Read more</summary>\n\nDetails…\n</details>",
    exec: (e, r) => {
      clear(e, r);
      e.chain()
        .focus()
        .insertContent({
          type: "details",
          content: [
            {
              type: "summary",
              content: [{ type: "text", text: "Read more" }],
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Details…" }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "embed",
    title: "Embed Markdown file",
    description: "Show another .md file here",
    aliases: ["embed", "include", "transclude", "markdown", "file"],
    icon: FileInput,
    category: "Advanced",
    sample: "![[notes.md]]",
    exec: async (e, r) => {
      const source = await desktop?.pickMarkdownEmbed(currentFilePath(e));
      if (!source) return;
      clear(e, r);
      e.chain()
        .focus()
        .insertContent({ type: "markdownEmbed", attrs: { source } })
        .run();
    },
  },
  {
    id: "table",
    title: "Table",
    description: "3 × 3 table",
    aliases: ["table", "grid"],
    icon: Table,
    category: "Advanced",
    sample: "| Col A | Col B |\n| ----- | ----- |\n| 1     | 2     |",
    exec: (e, r) => {
      clear(e, r);
      e.chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: "image",
    title: "Image file",
    description: "Insert a local image",
    aliases: ["image", "img", "picture", "photo"],
    icon: FileImage,
    category: "Advanced",
    sample: "![alt text](images/photo.png)",
    exec: async (e, r) => {
      const source = await desktop?.pickImage(currentFilePath(e));
      if (!source) return;
      clear(e, r);
      e.chain().focus().setImage({ src: source }).run();
    },
  },
  {
    id: "image-url",
    title: "Image from URL",
    description: "Insert a remote image",
    aliases: ["imageurl", "remoteimage", "webimage", "urlimage"],
    icon: ImageIcon,
    category: "Advanced",
    sample: "![alt text](https://…)",
    exec: (e, r) => {
      const url = window.prompt("Image URL");
      if (!url) return;
      clear(e, r);
      e.chain().focus().setImage({ src: url }).run();
    },
  },
  // ── Inline
  {
    id: "link",
    title: "Link",
    description: "Add a hyperlink",
    aliases: ["link", "url", "href"],
    icon: LinkIcon,
    category: "Inline",
    sample: "[click me](https://example.com)",
    exec: (e, r) => {
      const url = window.prompt("URL");
      if (!url) return;
      clear(e, r);
      e.chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: url })
        .run();
    },
  },
  {
    id: "highlight",
    title: "Highlight",
    description: "Mark selected text",
    aliases: ["highlight", "mark"],
    icon: Highlighter,
    category: "Inline",
    sample: "This is ==important==.",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleHighlight().run();
    },
  },
  {
    id: "bold",
    title: "Bold",
    description: "Bold text",
    aliases: ["bold", "b", "strong"],
    icon: Bold,
    category: "Inline",
    shortcut: "Cmd/Ctrl+B",
    sample: "**bold**",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleBold().run();
    },
  },
  {
    id: "italic",
    title: "Italic",
    description: "Italic text",
    aliases: ["italic", "i", "em"],
    icon: Italic,
    category: "Inline",
    shortcut: "Cmd/Ctrl+I",
    sample: "*italic*",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleItalic().run();
    },
  },
  {
    id: "underline",
    title: "Underline",
    description: "Underline text",
    aliases: ["underline", "u"],
    icon: Underline,
    category: "Inline",
    shortcut: "Cmd/Ctrl+U",
    sample: "__underlined__",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleUnderline().run();
    },
  },
  {
    id: "strike",
    title: "Strikethrough",
    description: "Cross out",
    aliases: ["strike", "strikethrough", "s"],
    icon: Strikethrough,
    category: "Inline",
    shortcut: "Cmd/Ctrl+Shift+X",
    sample: "~~gone~~",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleStrike().run();
    },
  },
  {
    id: "inline-code",
    title: "Inline code",
    description: "Monospace inline",
    aliases: ["code", "inline", "`"],
    icon: Code,
    category: "Inline",
    shortcut: "Cmd/Ctrl+E",
    sample: "Use `npm run dev` to start.",
    exec: (e, r) => {
      clear(e, r);
      e.chain().focus().toggleCode().run();
    },
  },
];

const availableCommands = desktop
  ? SLASH_ITEMS
  : SLASH_ITEMS.filter(({ id }) => id !== "embed" && id !== "image");

export function filterSlashItems(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return availableCommands;
  return availableCommands.filter((item) => {
    if (item.title.toLowerCase().includes(q)) return true;
    if (item.id.includes(q) || item.description.toLowerCase().includes(q)) return true;
    return item.aliases.some((a) => a.toLowerCase().includes(q));
  });
}
