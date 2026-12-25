import devServer from "@hono/vite-dev-server";
import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import gameBuildOutput from "./scripts/build-output";

const __dirname = import.meta.dirname;

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isPages = mode === "pages";

  return {
    // Relative asset URLs work for both <user>.github.io/<repo>/ and <user>.github.io/.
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
      ...(isPages ? [] : [gameBuildOutput()]),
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
      outDir: path.resolve(__dirname, isPages ? "dist-pages" : "dist/public"),
      emptyOutDir: true,
    },
  };
});
