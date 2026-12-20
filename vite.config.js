import { resolve } from "node:path";
import { defineConfig } from "vite";
export default defineConfig({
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
