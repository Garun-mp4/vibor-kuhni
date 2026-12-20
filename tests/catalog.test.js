import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, scryptSync } from "node:crypto";
import sharp from "sharp";
import { openStore } from "../server/store.js";
import { serve } from "../server/http.js";
import { redirectOldLinks } from "../server/redirect.js";
import { once } from "node:events";
import {
  parsePrice,
  rub,
  validPrice,
  moscowDate,
  phase,
  emptyProduct,
} from "../catalog/model.js";

test("Суммы в копейках, без скрытого округления", () => {
  for (const value of [
    "0",
    "-1",
    "1,002",
    "+1",
    "1e4",
    "1 00",
    "1000000000",
    "",
    "1.5.0",
    "1 234 56",
    "0,00",
  ])
    assert.equal(parsePrice(value), null);
  for (const value of ["52 900,75 ₽", "52 900.75", "52 900,75", "52900.75"])
    assert.equal(parsePrice(value), 5290075);
  for (const n of [1, 100, 100101, 99999999999])
    assert.equal(parsePrice(rub(n)), n);
  assert(!validPrice(0.1));
});
test("Акция начинается и заканчивается в полночь Москвы", () => {
  const a = { enabled: true, start: "2026-03-31", end: "2026-04-01" };
  const at = (iso) => phase(a, moscowDate(new Date(iso)));
  assert.equal(at("2026-03-30T20:59:59Z"), "Запланирована");
  assert.equal(at("2026-03-30T21:00:00Z"), "Действует");
  assert.equal(at("2026-04-01T20:59:59.999Z"), "Действует");
  assert.equal(at("2026-04-01T21:00:00Z"), "Завершена");
  a.enabled = false;
  assert.equal(at("2026-04-01T10:00:00Z"), "Снята с показа");
});
async function temp(t) {
  const home = await mkdtemp(join(tmpdir(), "vybor-test-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  return home;
}
test("Чистый старт, проверка данных, защита связей, откат группы и перезапуск", async (t) => {
  const home = await temp(t);
  const s = await openStore(home, false);
  const save = (entry, kind = "products") =>
    s.change({ kind, entry, action: "save" });
  assert.equal(s.read().products.length, 0);
  const draft = save(emptyProduct()).db.products[0];
  assert.throws(() => save({ ...draft, status: "live" }), /название/);
  assert.throws(
    () => s.change({ kind: "products", entry: draft, action: "delete" }),
    /архив/,
  );
  const id = await s.images.add(await readFile("public/0.jpg"));
  const p = {
    ...emptyProduct(),
    name: "Тест",
    description: "Описание",
    category: "beds",
    factory: "mgs",
    mode: "from",
    unit: "пара",
    amount: 100,
    status: "live",
    sku: "ЛР-01",
    photos: [id],
    cover: id,
  };
  const a = save(p).db.products[0];
  assert.throws(() => save({ ...p, sku: "  лр-01 " }), /артикул/);
  const b = save({ ...p, factory: "renessans" }).db.products[0];
  const c = save({ ...p, mode: "request", amount: null, sku: "" }).db
    .products[0];
  for (const data of [
    { factory: "missing" },
    { photos: ["fake"] },
    { unit: "??" },
    { amount: -1 },
    { amount: 0 },
    { amount: 0.1 },
    { mode: "request" },
    { mode: "unknown" },
    { status: "fake" },
    { description: "  " },
  ])
    assert.throws(() => save({ ...p, sku: "", ...data }));
  for (const invalid of [
    { ...b, amount: 0 },
    { ...b, version: 0 },
    { ...c, amount: 1 },
  ]) {
    assert.throws(() =>
      s.change({ action: "prices", rows: [{ ...a, amount: 122 }, invalid] }),
    );
    assert.deepEqual(
      s.read().products.find((x) => x.id === a.id),
      a,
    );
  }
  const factory = s.read().factories[0];
  assert.throws(() =>
    s.change({ kind: "factories", entry: factory, action: "delete" }),
  );
  save({ ...factory, visible: false }, "factories");
  assert.deepEqual(
    s.public().products.map((x) => x.id),
    [b.id],
  );
  assert(!("version" in s.public().products[0]));
  assert.throws(() =>
    save(
      {
        name: "Акция",
        terms: "Условия",
        category: "beds",
        products: [],
        enabled: true,
        photo: "",
        start: "2026-02-29",
        end: "2026-03-10",
      },
      "offers",
    ),
  );
  const before = s.read();
  s.close();
  const reopened = await openStore(home, false);
  assert.deepEqual(reopened.read(), before);
  assert(reopened.images.has(id));
  reopened.close();
});
test("Старые ссылки ведут к общей витрине и админке с сохранением фильтров", async (t) => {
  const origin = "http://127.0.0.1:5187";
  const redirect = redirectOldLinks(origin, 0);
  await once(redirect, "listening");
  t.after(() => redirect.close());
  const old = "http://127.0.0.1:" + redirect.address().port;
  for (const path of [
    "/",
    "/admin/",
    "/catalog/?category=kitchens&factory=mgs",
  ]) {
    const response = await fetch(old + path, { redirect: "manual" });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), origin + path);
  }
  const post = await fetch(old + "/api/change", {
    method: "POST",
    redirect: "manual",
  });
  assert.equal(post.status, 405);
});
test("HTTP — настройка, авторизация, загрузка, изоляция и выход", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "vybor-http-"));
  const { server, url } = await serve(home, { port: 0 });
  t.after(
    () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  );
  t.after(() => rm(home, { recursive: true, force: true }));
  const password = randomUUID();
  let cookie = "";
  const send = (route, data, origin = url) =>
    fetch(url + "/api/" + route, {
      method: "POST",
      headers: { cookie, origin, "x-catalog": "local" },
      body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
    });
  for (const route of ["change", "upload", "logout"])
    assert.equal((await send(route, {})).status, 401);
  assert.equal((await fetch(url + "/api/admin")).status, 401);
  await assert.rejects(access(join(home, "first-login.txt")), {
    code: "ENOENT",
  });
  const email = "admin@example.ru";
  for (const bad of [
    undefined,
    [],
    "a@",
    "admin@bad domain.ru",
    "a@b@c.ru",
    "a..b@example.ru",
  ])
    assert.equal((await send("login", { email: bad, password })).status, 422);
  assert.equal(
    (await send("login", { email, password }, "http://localhost:1111")).status,
    403,
  );
  assert.equal((await send("login", { email, password: "x" })).status, 422);
  const auth = await send("login", { email, password });
  assert.equal(auth.status, 200);
  assert.equal((await auth.json()).setup, false);
  assert.match(auth.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  cookie = auth.headers.get("set-cookie").split(";")[0];
  assert.equal(
    (await fetch(url + "/api/admin", { headers: { cookie } })).status,
    200,
  );
  assert.equal((await send("upload", Buffer.from("<svg></svg>"))).status, 422);
  assert.equal(
    (await send("upload", Buffer.alloc(10 * 1024 * 1024 + 1))).status,
    413,
  );
  const sample = await sharp("public/bedroom.webp")
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const { id } = await (await send("upload", sample)).json();
  assert(id);
  const full = url + "/api/photo/" + id;
  assert.equal((await fetch(full)).status, 404);
  assert.equal((await fetch(full + "?private")).status, 401);
  const catalog = async () => (await fetch(url + "/api/catalog")).json();
  const save = async (entry) => {
    const response = await send("change", {
      action: "save",
      kind: "products",
      entry,
    });
    assert.equal(response.status, 200);
    return (await response.json()).db.products[0];
  };
  assert.equal((await catalog()).demo, false);
  assert.deepEqual((await catalog()).products, []);
  const draft = await save({
    ...emptyProduct(),
    name: "Проект из админки",
    category: "kitchens",
    factory: "mgs",
    description: "Кухня по размерам",
    mode: "request",
    amount: null,
    photos: [id],
    cover: id,
  });
  assert.deepEqual((await catalog()).products, []);
  const live = await save({ ...draft, status: "live" });
  assert.deepEqual(
    (await catalog()).products.map((p) => p.id),
    [live.id],
  );
  assert.equal((await fetch(full)).status, 200);
  await save({ ...live, status: "hidden" });
  assert.deepEqual((await catalog()).products, []);
  assert.equal((await fetch(full)).status, 404);
  assert.equal((await fetch(url + "/catalog/?model=" + live.id)).status, 404);
  for (const small of [true, false]) {
    const result = await fetch(full + "?private" + (small ? "&small" : ""), {
      headers: { cookie },
    });
    const meta = await sharp(
      Buffer.from(await result.arrayBuffer()),
    ).metadata();
    assert.equal(meta.format, "webp");
    assert(meta.height > meta.width && meta.height <= (small ? 400 : 2000));
    assert(!meta.exif);
  }
  for (const path of [
    "/catalog.sqlite",
    "/first-login.txt",
    "/images/" + id + ".webp",
    "/server/start.js",
    "/server/auth.js",
    "/docs/PROMPT-admin-astra.md",
    "/.git/config",
    "/api/photo/../catalog.sqlite",
  ])
    assert.equal((await fetch(url + path)).status, 404);
  assert.equal((await send("logout", {})).status, 200);
  assert.equal((await send("change", {})).status, 401);
  assert.equal(
    (await send("login", { email, password: randomUUID() })).status,
    403,
  );
  assert.equal((await send("login", { password })).status, 422);
  const wrongEmail = await send("login", {
    email: "other@example.ru",
    password,
  });
  const wrongPassword = await send("login", { email, password: randomUUID() });
  assert.equal(wrongEmail.status, 403);
  assert.equal(wrongPassword.status, 403);
  assert.deepEqual(await wrongEmail.json(), await wrongPassword.json());
  const state = await (await fetch(url + "/api/session")).json();
  assert.equal(state.setup, false);
  assert.equal(state.linkEmail, false);
  assert.equal(state.active, false);
  assert(!JSON.stringify(state).includes(email));
  const login = await send("login", { email: "  Admin@EXAMPLE.RU ", password });
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie").split(";")[0];
  assert.equal((await send("login", { email, password })).status, 200);
  assert.equal(
    (await fetch(url + "/api/admin", { headers: { cookie } })).status,
    401,
  );
});
test("Привязка почты требует старый пароль и выполняется один раз", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "vybor-legacy-"));
  const old = await openStore(home, false);
  const before = old.read();
  old.close();
  const sql = new DatabaseSync(join(home, "catalog.sqlite"));
  const password = randomUUID();
  const email = "admin@example.ru";
  const salt = randomUUID();
  const hash = scryptSync(password, salt, 64).toString("hex");
  sql
    .prepare("INSERT INTO settings VALUES('account',?)")
    .run(salt + ":" + hash);
  sql.close();
  const { server, url } = await serve(home, { port: 0 });
  t.after(async () => {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
    await rm(home, { recursive: true, force: true });
  });
  const session = async () => (await fetch(url + "/api/session")).json();
  const login = (email, password) =>
    fetch(url + "/api/login", {
      method: "POST",
      headers: { origin: url, "x-catalog": "local" },
      body: JSON.stringify({ email, password }),
    });
  assert.equal((await session()).linkEmail, true);
  assert.equal((await login(email, randomUUID())).status, 403);
  assert.equal((await session()).linkEmail, true);
  const res = await login(email, password);
  assert.equal(res.status, 200);
  const cookie = res.headers.get("set-cookie").split(";")[0];
  assert.deepEqual(
    await (await fetch(url + "/api/admin", { headers: { cookie } })).json(),
    before,
  );
  assert.equal((await session()).linkEmail, false);
  assert.equal((await login("changed@example.ru", password)).status, 403);
  assert.equal((await login(email, password)).status, 200);
  for (let n = 0; n < 6; n++)
    assert.equal((await login(email, randomUUID())).status, 403);
  assert.equal((await login(email, password)).status, 429);
});
test("Контраст текста на обеих основных поверхностях", () => {
  function luminance(hex) {
    const [r, g, b] = hex
      .match(/../g)
      .map((s) => parseInt(s, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  for (const fg of ["1d1d1f", "606066", "0066cc", "ae2924", "197044", "696970"])
    for (const bg of ["ffffff", "f5f5f7", "eef6ff"])
      assert(
        (luminance(bg) + 0.05) / (luminance(fg) + 0.05) >= 4.5,
        fg + " / " + bg,
      );
});
test("Vite не выдаёт служебный код, БД и закрытые фотографии", async (t) => {
  const { createServer } = await import("vite");
  const home = await temp(t);
  const s = await openStore(home, false);
  const id = await s.images.add(await readFile("public/6.jpg"));
  const file = s.images.path(id);
  s.close();
  const vite = await createServer({ server: { port: 0 }, logLevel: "silent" });
  try {
    await vite.listen();
    const base = vite.resolvedUrls.local[0];
    assert(base.startsWith("http://127.0.0.1:"));
    const fsPath = (name) => "@fs/" + name.replaceAll("\\", "/");
    for (const path of [
      "server/http.js",
      "server/auth.js",
      "docs/PROMPT-admin-astra.md",
      fsPath(file),
      fsPath(join(home, "catalog.sqlite")),
    ]) {
      // Запрашиваем именно файл, чтобы Vite не подставлял главную страницу.
      const result = await fetch(base + path, {
        headers: { Accept: "application/octet-stream" },
      });
      assert([403, 404].includes(result.status), path + " " + result.status);
    }
  } finally {
    await vite.close();
  }
});
