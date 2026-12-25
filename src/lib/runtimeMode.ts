/**
 * GitHub Pages serves only static files: there is no Node/Hono process, no
 * `/api/trpc` endpoint and no MySQL database. Detect that environment either
 * from the dedicated `build:pages` bundle or from a `*.github.io` hostname.
 */
export const IS_STATIC_PAGES =
  import.meta.env.VITE_GITHUB_PAGES === "1" ||
  (typeof window !== "undefined" && window.location.hostname.toLowerCase().endsWith("github.io"));
