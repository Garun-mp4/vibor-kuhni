import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { openStore } from "../server/store.js";
import { serve } from "../server/http.js";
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
test("HTTP — настройка, авторизация, загрузка, изоляция и выход", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "vybor-http-"));
  const { server, url, setupFile } = await serve(home, { port: 0 });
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
  const code = await readFile(setupFile, "utf8");
  assert.equal(
    (await send("login", { code, password }, "http://localhost:1111")).status,
    403,
  );
  assert.equal((await send("login", { code: "", password })).status, 403);
  assert.equal((await send("login", { code, password: "x" })).status, 422);
  const auth = await send("login", { code, password });
  assert.equal(auth.status, 200);
  await assert.rejects(access(setupFile));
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
    "/docs/PROMPT-admin-astra.md",
    "/.git/config",
    "/api/photo/../catalog.sqlite",
  ])
    assert.equal((await fetch(url + path)).status, 404);
  assert.equal((await send("logout", {})).status, 200);
  assert.equal((await send("change", {})).status, 401);
  assert.equal(
    (await send("login", { code, password: randomUUID() })).status,
    403,
  );
  assert.equal((await send("login", { password })).status, 200);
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
      "docs/PROMPT-admin-astra.md",
      fsPath(file),
      fsPath(join(home, "catalog.sqlite")),
    ]) {
      const result = await fetch(base + path);
      assert([403, 404].includes(result.status), path + " " + result.status);
    }
  } finally {
    await vite.close();
  }
});
