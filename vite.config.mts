import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const require = createRequire(import.meta.url);
const manifest = require("./package.json") as { dependencies: Record<string, string> };
const fontPackages = Object.keys(manifest.dependencies).filter(
  (name) => name.startsWith("@fontsource")
);

function bundledPackageDirectory(id: string): string | undefined {
  if (id.includes("\0")) return undefined;
  const directory = "/node_modules/";
  const start = id.lastIndexOf(directory);
  if (start < 0) return undefined;
  const prefix = id.slice(0, start + directory.length);
  const name = /^(?:@[^/]+\/)?[^/]+/.exec(id.slice(prefix.length))?.[0];
  return name ? prefix + name : undefined;
}

function releaseMetadata(): Plugin {
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob: https:",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");

  return {
    name: "pretty-md-release-metadata",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace(
        "<!-- production-csp -->",
        `<meta http-equiv="Content-Security-Policy" content="${policy}" />`
      );
    },
    generateBundle(_options, bundle) {
      const packages = new Set(fontPackages.map((name) => join(process.cwd(), "node_modules", name)));
      for (const asset of Object.values(bundle)) {
        if (asset.type !== "chunk") continue;
        for (const id of asset.moduleIds) {
          const directory = bundledPackageDirectory(id);
          if (directory) packages.add(directory);
        }
      }
      const notices = [...packages].sort().map((directory) => {
        const { name, version, license } = require(join(directory, "package.json"));
        const files = readdirSync(directory).filter((file) =>
          /^(?:licen[cs]e|copying|notice)(?:[._-].*)?$/i.test(file)
        );
        const text = files.map((file) => readFileSync(join(directory, file), "utf8").trim());
        return [`${name} ${version} (${license})`, ...text].join("\n\n");
      });
      this.emitFile({
        type: "asset",
        fileName: "THIRD-PARTY-NOTICES.txt",
        source: notices.join("\n\n----------------------------------------\n\n") + "\n",
      });
      this.emitFile({
        type: "asset",
        fileName: "LICENSE.txt",
        source: readFileSync(require.resolve("./LICENSE"), "utf8"),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), releaseMetadata()],
  base: "./",
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/node_modules\/(lowlight|highlight\.js)\//.test(id)) return "syntax-highlighting";
          if (/\/node_modules\/(markdown-it|markdown-it-task-lists)\//.test(id)) return "markdown-parser";
        },
      },
    },
  },
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
  },
});
