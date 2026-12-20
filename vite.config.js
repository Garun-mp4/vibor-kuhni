import { resolve } from "node:path";
import { defineConfig } from "vite";
import { getReviews } from "./server/reviews.js";

function installReviews(server) {
  server.middlewares.use("/api/reviews", async (_req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(await getReviews()));
  });
}

export default defineConfig({
  plugins: [
    {
      name: "local-reviews",
      configureServer: installReviews,
      configurePreviewServer: installReviews,
    },
  ],
  server: {
    host: "127.0.0.1",
    fs: {
      allow: [import.meta.dirname],
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,sqlite,sqlite-*,db}",
        "**/.git/**",
        "**/server/**",
        "**/docs/**",
        "**/tests/**",
        "**/first-login.txt",
      ],
    },
  },
  preview: { host: "127.0.0.1" },
  build: {
    rolldownOptions: {
      input: Object.fromEntries(
        [
          "index",
          "podhod/index",
          "admin/index",
          "catalog/index",
          "fabriki/renessans/index",
          "fabriki/mgs/index",
        ].map((n) => [n, resolve(import.meta.dirname, n + ".html")]),
      ),
    },
  },
});
