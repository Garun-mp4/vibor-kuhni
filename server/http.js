import { createServer } from "node:http";
import { randomBytes, timingSafeEqual, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { readFile, writeFile, rm, readdir } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { maxBytes } from "../catalog/model.js";
import { check, openStore } from "./store.js";

const derive = promisify(scrypt);
const token = () => randomBytes(24).toString("base64url");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
};
async function body(req, photo) {
  const max = photo ? maxBytes : 512000;
  let length = 0;
  const chunks = [];
  for await (const part of req) {
    length += part.length;
    check(
      length <= max,
      photo ? "Файл больше 10 МБ." : "Слишком много данных.",
      413,
    );
    chunks.push(part);
  }
  const raw = Buffer.concat(chunks);
  if (photo) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
  } catch {}
  check(false, "Не удалось прочитать данные.", 400);
}

export async function serve(home, { port = 5186, demo = false } = {}) {
  const store = await openStore(home, demo);
  const assets = new Map();
  for (const f of await readdir(dist, { recursive: true })) {
    if (Object.hasOwn(types, extname(f)))
      assets.set("/" + f.replaceAll("\\", "/"), join(dist, f));
  }
  const setupFile = join(home, "first-login.txt");
  const key = store.setting("account") ? null : token();
  const sessions = new Map();
  const cookie = demo ? "vkDemo" : "vkLocal";
  let failed = 0,
    blocked = 0,
    authBusy = false;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    function json(data, status = 200) {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    }
    try {
      const host = "127.0.0.1:" + server.address().port;
      check(
        req.headers.host === host,
        "Откройте локальный адрес сервера.",
        403,
      );
      const url = new URL(req.url, "http://" + host);
      const path = url.pathname;
      if (path === "/admin" || path === "/catalog") {
        res.writeHead(308, { Location: path + "/" + url.search });
        return res.end();
      }
      const post = req.method === "POST";
      check(
        post || req.method === "GET" || req.method === "HEAD",
        "Недоступный метод.",
        405,
      );
      const sid = req.headers.cookie
        ?.split(/;\s*/)
        .find((s) => s.startsWith(cookie + "="))
        ?.slice(cookie.length + 1);
      const active = sessions.get(sid) > Date.now();
      const auth = () =>
        check(active, "Войдите снова. Изменения не сохранены.", 401);
      const account = store.setting("account");
      if (post) {
        check(
          req.headers.origin === "http://" + host &&
            req.headers["x-catalog"] === "local",
          "Запрос отклонён.",
          403,
        );
        if (path === "/api/login") {
          const { password, code } = await body(req);
          check(
            !authBusy && blocked <= Date.now(),
            "Подождите минуту и попробуйте снова.",
            429,
          );
          check(
            typeof password === "string" &&
              password.length >= 10 &&
              password.length <= 128,
            "Пароль должен содержать от 10 до 128 символов.",
          );
          authBusy = true;
          try {
            const [salt, hash] = account ? account.split(":") : [token()];
            const value = await derive(password, salt, 64);
            if (
              !(account
                ? timingSafeEqual(value, Buffer.from(hash, "hex"))
                : key && code === key)
            ) {
              if (++failed >= 6) {
                blocked = Date.now() + 60000;
                failed = 0;
              }
              check(
                false,
                account ? "Неверный пароль." : "Проверьте код первого входа.",
                403,
              );
            }
            failed = 0;
            if (!account) {
              store.init("account", salt + ":" + value.toString("hex"));
              await rm(setupFile, { force: true });
            }
            const id = token();
            for (const [s, t] of sessions)
              if (t < Date.now()) sessions.delete(s);
            sessions.set(id, Date.now() + 12 * 3600000);
            res.setHeader(
              "Set-Cookie",
              cookie +
                "=" +
                id +
                "; Path=/api/; HttpOnly; SameSite=Strict; Max-Age=43200",
            );
            return json({ ok: true });
          } finally {
            authBusy = false;
          }
        }
        auth();
        if (path === "/api/logout") {
          sessions.delete(sid);
          res.setHeader(
            "Set-Cookie",
            cookie + "=; Path=/api/; HttpOnly; SameSite=Strict; Max-Age=0",
          );
          return json({ ok: true });
        }
        if (path === "/api/upload")
          return json({ id: await store.images.add(await body(req, true)) });
        if (path === "/api/change") {
          const data = await body(req);
          check(sessions.get(sid) > Date.now(), "Войдите снова.", 401);
          return json(store.change(data));
        }
        check(false, "Команда не найдена.", 404);
      }
      if (path === "/api/session")
        return json({ active, setup: !account, demo });
      if (path === "/api/admin") {
        auth();
        return json(store.read());
      }
      if (path === "/api/catalog") return json(store.public());
      if (path.startsWith("/api/photo/")) {
        const id = path.slice("/api/photo/".length);
        if (url.searchParams.has("private")) auth();
        else {
          const db = store.public();
          check(
            db.products.some((p) => p.photos.includes(id)) ||
              db.offers.some((a) => a.photo === id),
            "Снимок недоступен.",
            404,
          );
        }
        check(store.images.has(id), "Снимок не найден.", 404);
        const file = await readFile(
          store.images.path(id, url.searchParams.has("small")),
        );
        res.setHeader("Content-Type", "image/webp");
        return res.end(file);
      }
      const file = assets.get(path.endsWith("/") ? path + "index.html" : path);
      check(file, "Страница не найдена.", 404);
      if (/^\/(admin|catalog)\//.test(path)) {
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
        );
        if (
          path.startsWith("/catalog/") &&
          url.searchParams.has("model") &&
          !store
            .public()
            .products.some((p) => p.id === url.searchParams.get("model"))
        )
          res.statusCode = 404;
      }
      res.setHeader("Content-Type", types[extname(file)]);
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
    } catch (e) {
      if (!e.status) console.error(e.message);
      json(
        {
          error: e.status
            ? e.message
            : "Не удалось выполнить операцию. Проверьте данные и повторите.",
          field: e.field,
        },
        e.status || 500,
      );
    }
  });
  server.on("close", store.close);
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(port, "127.0.0.1", ok),
  );
  const url = "http://127.0.0.1:" + server.address().port;
  if (key) await writeFile(setupFile, key, { mode: 0o600 });
  return { url, server, setupFile: key ? setupFile : null };
}
