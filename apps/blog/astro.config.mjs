import { defineConfig } from "astro/config";

// Served at /blog on the same domain as the web app.
export default defineConfig({
  site: "https://www.bondedhq.xyz",
  base: "/blog",
  trailingSlash: "always",
  // The docs dev server also defaults to 4321; the web app proxies /blog here.
  server: { port: 4322 },
  // The preview card (src/pages/og.png.ts) is drawn by resvg, a native module: load it, don't bundle it.
  vite: {
    environments: { prerender: { resolve: { external: ["@bonded/og", "@resvg/resvg-js"] } } },
  },
});
