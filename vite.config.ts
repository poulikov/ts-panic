import devServer from "@hono/vite-dev-server";
import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import gameBuildOutput from "./scripts/build-output";

const __dirname = import.meta.dirname;

// Root index.html can hold the published static site for branch-based GitHub
// Pages. The source Vite HTML entry lives in index.dev.html; mapping it to the
// bundle key "index" keeps emitted filenames index-[hash].js and index.html.
function renameHtmlBundle(): Plugin {
  return {
    name: "rename-html-bundle",
    apply: "build",
    enforce: "post",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const asset = bundle["index.dev.html"];
        if (asset && asset.type === "asset") {
          asset.fileName = "index.html";
          bundle["index.html"] = asset;
          delete bundle["index.dev.html"];
        }
      },
    },
  };
}

function devRootHtml(): Plugin {
  return {
    name: "dev-root-html",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url === "/" || req.url?.startsWith("/index.html")) {
          req.url = "/index.dev.html";
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const isPages = mode === "pages";

  return {
    base: isPages ? "./" : "/",
    define: isPages
      ? { "import.meta.env.VITE_GITHUB_PAGES": JSON.stringify("1") }
      : undefined,
    plugins: [
      {
        name: "kimi-preview-host",
        config(config) {
          const hosts = config.server?.allowedHosts;
          if (hosts === true || hosts?.includes("3000.proxy.internal")) return;
          return { server: { allowedHosts: ["3000.proxy.internal"] } };
        },
      },
      ...(isPages ? [] : [devServer({ entry: "api/boot.ts", exclude: [/^\/(?!api\/).*$/] })]),
      react(),
      ...(isPages ? [renameHtmlBundle()] : [devRootHtml(), gameBuildOutput(), renameHtmlBundle()]),
    ],
    server: {
      port: 3000,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "@contracts": path.resolve(__dirname, "./contracts"),
        "@db": path.resolve(__dirname, "./db"),
        "db": path.resolve(__dirname, "./db"),
      },
    },
    envDir: path.resolve(__dirname),
    build: {
      rollupOptions: {
        input: { index: path.resolve(__dirname, "index.dev.html") },
      },
      outDir: path.resolve(__dirname, isPages ? "dist-pages" : "dist/public"),
      emptyOutDir: true,
      ...(isPages ? { assetsInlineLimit: 10_000_000 } : {}),
    },
  };
});
