import DOMPurify from "dompurify";
import { desktop } from "./platform";
import { Extension, mergeAttributes, Node } from "@tiptap/core";
import Image, { type ImageOptions } from "@tiptap/extension-image";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from "@tiptap/react";
import MarkdownIt, { type MarkdownIt as MarkdownParser } from "markdown-it";
import { useEffect, useMemo, useRef, useState } from "react";

interface FileAwareOptions {
  filePath: string | null;
}

interface EmbedResult {
  path: string;
  content: string;
}

function markdownEmbedPlugin(md: MarkdownParser) {
  md.inline.ruler.before("image", "markdown_embed", (state, silent) => {
    const rest = state.src.slice(state.pos);
    const wiki = /^!\[\[([^\]\n]+)\]\]/.exec(rest);
    const directive = /^\{\{(?:embed|include):\s*([^}\n]+?)\s*\}\}/i.exec(rest);
    const match = wiki ?? directive;
    if (!match) return false;

    if (!silent) {
      const token = state.push("markdown_embed", "", 0);
      token.attrSet("source", match[1].trim());
    }
    state.pos += match[0].length;
    return true;
  });

  md.renderer.rules.markdown_embed = (tokens, index) => {
    const source = String(tokens[index].attrGet("source") ?? "");
    return `<div data-markdown-embed="${md.utils.escapeHtml(source)}"></div>`;
  };
}

function frontmatterPlugin(md: MarkdownParser) {
  md.block.ruler.before(
    "hr",
    "frontmatter",
    (state, startLine, endLine, silent) => {
      if (startLine !== 0) return false;
      const start = state.bMarks[startLine] + state.tShift[startLine];
      const max = state.eMarks[startLine];
      if (state.src.slice(start, max).trim() !== "---") return false;

      let closeLine = startLine + 1;
      for (; closeLine < endLine; closeLine += 1) {
        const from = state.bMarks[closeLine] + state.tShift[closeLine];
        const to = state.eMarks[closeLine];
        if (/^(---|\.\.\.)\s*$/.test(state.src.slice(from, to))) break;
      }
      if (closeLine >= endLine) return false;
      if (silent) return true;

      const token = state.push("frontmatter", "", 0);
      token.block = true;
      token.map = [startLine, closeLine + 1];
      token.content = state.getLines(startLine + 1, closeLine, 0, false).replace(/\n$/, "");
      state.line = closeLine + 1;
      return true;
    }
  );

  md.renderer.rules.frontmatter = (tokens, index) => {
    const value = encodeURIComponent(tokens[index].content);
    return `<pre data-frontmatter="${value}"></pre>`;
  };
}

export const Details = Node.create({
  name: "details",
  group: "block",
  content: "summary block*",
  defining: true,

  addAttributes() {
    return {
      open: {
        default: false,
        parseHTML: (element) => element.hasAttribute("open"),
        renderHTML: (attributes) => (attributes.open ? { open: "" } : {}),
      },
      // `open` is the transient UI state. `defaultOpen` remembers what the
      // source Markdown actually contained so clicking a disclosure never
      // rewrites the file merely to persist a viewing preference.
      defaultOpen: {
        default: false,
        parseHTML: (element) => element.hasAttribute("open"),
        rendered: false,
      },
    };
  },

  parseHTML() {
    return [{ tag: "details" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["details", mergeAttributes(HTMLAttributes), 0];
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write(node.attrs.defaultOpen ? "<details open>" : "<details>");
          state.ensureNewLine();
          state.renderContent(node);
          state.write("</details>");
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

export const Summary = Node.create({
  name: "summary",
  content: "inline*",
  defining: true,

  parseHTML() {
    return [{ tag: "summary" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["summary", mergeAttributes(HTMLAttributes), 0];
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write("<summary>");
          state.renderInline(node);
          state.write("</summary>");
          state.ensureNewLine();
          state.write("\n");
        },
        parse: {},
      },
    };
  },
});

function FrontmatterView({ node }: ReactNodeViewProps) {
  return (
    <NodeViewWrapper className="prettymd-frontmatter" contentEditable={false}>
      <div className="prettymd-frontmatter-label">Frontmatter</div>
      <pre>{node.attrs.raw}</pre>
    </NodeViewWrapper>
  );
}

export const Frontmatter = Node.create({
  name: "frontmatter",
  // Win the <pre> parse match over CodeBlockLowlight.
  priority: 1000,
  group: "block",
  atom: true,
  isolating: true,

  addAttributes() {
    return {
      raw: {
        default: "",
        parseHTML: (element) => {
          const encoded = element.getAttribute("data-frontmatter") ?? "";
          try {
            return decodeURIComponent(encoded);
          } catch {
            return encoded;
          }
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "pre[data-frontmatter]" }];
  },

  renderHTML({ node }) {
    return ["pre", { "data-frontmatter": encodeURIComponent(node.attrs.raw) }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FrontmatterView);
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write(`---\n${node.attrs.raw}\n---`);
          state.closeBlock(node);
        },
        parse: { setup: frontmatterPlugin },
      },
    };
  },
});

const embeddedMarkdown = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: false,
  typographer: true,
});

function sanitizeMarkdownHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "button", "iframe"],
    FORBID_ATTR: ["style", "srcset"],
  });
}

const sanitizedParsers = new WeakSet<MarkdownParser>();

export const SanitizeMarkdownHtml = Extension.create({
  name: "sanitizeMarkdownHtml",
  addStorage() {
    return {
      markdown: {
        parse: {
          setup(parser: MarkdownParser) {
            if (sanitizedParsers.has(parser)) return;
            const render = parser.render.bind(parser);
            parser.render = (...args) => sanitizeMarkdownHtml(render(...args));
            sanitizedParsers.add(parser);
          },
        },
      },
    };
  },
});

function MarkdownEmbedView({ node, extension }: ReactNodeViewProps) {
  const source = String(node.attrs.source ?? "");
  const filePath = (extension.options as FileAwareOptions).filePath;
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [result, setResult] = useState<EmbedResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const refresh = () => setRefreshKey((value) => value + 1);
    window.addEventListener("focus", refresh);
    window.addEventListener("prettymd-file-saved", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("prettymd-file-saved", refresh);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError(null);
    if (!desktop) {
      setError("Local Markdown embeds are available in the desktop app.");
      return;
    }
    desktop
      .readMarkdownEmbed(filePath, source)
      .then((next) => {
        if (!cancelled) setResult(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [filePath, refreshKey, source]);

  const html = useMemo(
    () =>
      result ? sanitizeMarkdownHtml(embeddedMarkdown.render(result.content)) : "",
    [result]
  );

  useEffect(() => {
    if (!desktop || !result || !bodyRef.current) return;
    const images = [...bodyRef.current.querySelectorAll<HTMLImageElement>("img[src]")];
    for (const image of images) {
      const src = image.getAttribute("src");
      if (!src || /^(?:[a-z]+:|#|\/\/)/i.test(src)) continue;
      desktop
        .readAssetDataUrl(result.path, src)
        .then((dataUrl) => {
          if (dataUrl && image.isConnected) image.src = dataUrl;
        })
        .catch(() => {});
    }
  }, [html, result]);

  const openEmbeddedFile = () => {
    if (!result) return;
    window.dispatchEvent(
      new CustomEvent("prettymd-open-file", { detail: result.path })
    );
  };

  const handleBodyClick = async (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    const summary = target?.closest("summary");
    if (summary && bodyRef.current?.contains(summary)) {
      const scrollContainer = bodyRef.current.closest(
        ".prettymd-visual-pane"
      ) as HTMLElement | null;
      const summaryTop = summary.getBoundingClientRect().top;
      window.requestAnimationFrame(() => {
        if (!scrollContainer || !summary.isConnected) return;
        const delta = summary.getBoundingClientRect().top - summaryTop;
        if (Math.abs(delta) > 0.5) scrollContainer.scrollTop += delta;
      });
      return;
    }

    const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
    if (!anchor || !result) return;
    event.preventDefault();
    const href = anchor.getAttribute("href") ?? "";
    if (/^(?:https?:|mailto:)/i.test(href)) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    if (!desktop) return;
    const resolved = await desktop.resolveRelativePath(result.path, href);
    if (/\.(?:md|markdown|mdx|mdown|mkd)$/i.test(resolved.split("#")[0])) {
      window.dispatchEvent(
        new CustomEvent("prettymd-open-file", { detail: resolved.split("#")[0] })
      );
    }
  };

  return (
    <NodeViewWrapper
      className="prettymd-embed"
      data-source={source}
      contentEditable={false}
    >
      <div className="prettymd-embed-header">
        <span>Embedded Markdown</span>
        <button type="button" onClick={openEmbeddedFile} disabled={!result}>
          {source}
        </button>
      </div>
      {error ? (
        <div className="prettymd-embed-error">Could not embed: {error}</div>
      ) : result ? (
        <div
          ref={bodyRef}
          className="prettymd-embed-body"
          onClick={handleBodyClick}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <div className="prettymd-embed-loading">Loading…</div>
      )}
    </NodeViewWrapper>
  );
}

export const MarkdownEmbed = Node.create<FileAwareOptions>({
  name: "markdownEmbed",
  group: "block",
  atom: true,
  isolating: true,
  draggable: true,

  addOptions() {
    return { filePath: null };
  },

  addAttributes() {
    return {
      source: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-markdown-embed") ?? "",
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-markdown-embed]" }];
  },

  renderHTML({ node }) {
    return ["div", { "data-markdown-embed": node.attrs.source }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MarkdownEmbedView);
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write(`![[${node.attrs.source}]]`);
          state.closeBlock(node);
        },
        parse: { setup: markdownEmbedPlugin },
      },
    };
  },
});

function setImageAttributes(image: HTMLImageElement, attrs: Record<string, unknown>) {
  image.alt = typeof attrs.alt === "string" ? attrs.alt : "";
  image.title = typeof attrs.title === "string" ? attrs.title : "";
}

export const LocalImage = Image.extend<ImageOptions & FileAwareOptions>({
  addOptions() {
    return {
      ...(this.parent?.() ?? Image.options),
      filePath: null,
    };
  },

  addNodeView() {
    const filePath = this.options.filePath;
    return ({ node }) => {
      const image = document.createElement("img");
      image.draggable = true;

      let sourceVersion = 0;
      const updateSource = (src: string) => {
        const version = ++sourceVersion;
        if (!src) {
          image.removeAttribute("src");
          return;
        }
        if (/^(?:data:|https?:|blob:|\/\/)/i.test(src)) {
          image.src = src;
          return;
        }

        image.removeAttribute("src");
        if (!desktop) return;
        desktop.readAssetDataUrl(filePath, src).then((dataUrl) => {
          if (dataUrl && sourceVersion === version) image.src = dataUrl;
        }).catch(() => {});
      };

      setImageAttributes(image, node.attrs);
      updateSource(String(node.attrs.src ?? ""));

      return {
        dom: image,
        update(updatedNode) {
          if (updatedNode.type.name !== "image") return false;
          setImageAttributes(image, updatedNode.attrs);
          updateSource(String(updatedNode.attrs.src ?? ""));
          return true;
        },
        selectNode() {
          image.classList.add("ProseMirror-selectednode");
        },
        deselectNode() {
          image.classList.remove("ProseMirror-selectednode");
        },
      };
    };
  },
});
