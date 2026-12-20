import { createServer } from "node:http";

// Old bookmarks should reach the same admin and storefront without a second store.
export function redirectOldLinks(origin, port = 5186) {
  return createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      return res.end();
    }
    const target = new URL(origin);
    if (!req.url.startsWith("/")) {
      res.writeHead(400);
      return res.end();
    }
    res.writeHead(302, {
      Location: target.origin + req.url,
      "Cache-Control": "no-store",
    });
    res.end();
  }).listen(port, "127.0.0.1");
}
