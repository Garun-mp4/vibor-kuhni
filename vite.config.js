import { resolve } from "node:path";
import { defineConfig } from "vite";
export default defineConfig({
  build: {
    rolldownOptions: {
      input: Object.fromEntries(
        [
          "index",
          "podhod/index",
          "fabriki/renessans/index",
          "fabriki/mgs/index",
        ].map((n) => [n, resolve(import.meta.dirname, n + ".html")]),
      ),
    },
  },
});
