import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "../server/http.js";

const home = await mkdtemp(join(tmpdir(), "vk-browser-"));
const password = randomUUID();
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
let host = await serve(home, { port: 0, demo: true });
const ctx = await browser.newContext({
  locale: "ru-RU",
  viewport: { width: 1440, height: 960 },
});
await ctx.route("**/*", (route) =>
  new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue()
    : route.abort(),
);
ctx.setDefaultTimeout(5000);
const issues = [];
ctx.on("page", (page) => {
  page.on("pageerror", (e) => {
    issues.push(e);
    console.log("Ошибка", e.message);
  });
});
const page = await ctx.newPage();
const go = (path, p = page) => p.goto(host.url + path);
const loc = (s) => page.locator(s);
const btn = (name, p = page) => p.getByRole("button", { name, exact: true });
const click = async (name, p = page) => btn(name, p).click();
const see = (s, p = page) => p.getByText(s, { exact: true }).first().waitFor();
const fill = (s, value) => loc(s).fill(value);
const choose = (s, value) => loc(s).selectOption(value);
const key = (k) => page.keyboard.press(k);
async function login(first) {
  await go("/admin/");
  if (first) {
    await fill("[name=code]", await readFile(host.setupFile, "utf8"));
    await fill("[name=repeat]", password);
  }
  await fill("[name=password]", password);
  await click(first ? "Сохранить пароль и войти" : "Войти");
  await see("Добавить товар");
}
await mkdir("artifacts", { recursive: true });
const sizes = [
  [1440, 960],
  [1024, 840],
  [390, 844],
  [360, 800],
];
const resize = ([width, height]) => page.setViewportSize({ width, height });
async function snap(name, size) {
  await resize(size);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) => img.decode().catch(() => {})),
    );
  });
  await page.waitForTimeout(140);
  const overflow = await page.evaluate(() =>
    [
      document.scrollingElement,
      ...document.querySelectorAll(
        "dialog[open],.images,.model,.modalInner,.entry,.actions,.filters,tr,.field,.editorGrid",
      ),
    ]
      .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
      .map((el) => [el.tagName, el.className, el.clientWidth, el.scrollWidth]),
  );
  if (overflow.length) issues.push([name, size, overflow]);
  await page.screenshot({ path: "artifacts/" + name + "-" + size[0] + ".png" });
}
async function shots() {
  for (const size of sizes) {
    await snap("list", size);
    await loc("tbody input").nth(0).check();
    await loc("tbody input").nth(1).check();
    await loc("tbody input").nth(3).check();
    await click("Изменить цены");
    await fill("#bulk-0", "51 900");
    await snap("prices", size);
    await click("Отмена");
    await click("Снять выделение");
    await loc("#edit-LR-160").click();
    await snap("editor", size);
    await click("Вернуться к товарам");
    await see("Добавить товар");
  }
  console.log("12 снимков", JSON.stringify(issues));
  await resize(sizes[0]);
}
const stop = () =>
  new Promise((resolve) => {
    host.server.close(resolve);
    host.server.closeAllConnections();
  });
try {
  await login(true);
  if (!process.env.SKIP_SHOTS) await shots();
  const pub = async () =>
    await (await ctx.request.get(host.url + "/api/catalog")).json();
  const admin = async () =>
    await (await ctx.request.get(host.url + "/api/admin")).json();
  const get = async (sku) => (await pub()).products.find((p) => p.sku === sku);
  const name =
    "Кровать «Аврора» с высоким мягким изголовьем и подъёмным механизмом для просторной спальни 180 × 200";
  const sku = "AU-180";
  const back = () => click("Вернуться к товарам");
  const search = (q) => fill(".finder input", q);
  await choose('select[aria-label="Фабрика"]', "mgs");
  await choose('select[aria-label="Сортировка"]', "desc");
  await loc("tbody input").last().check();
  await loc("tbody .modelName").last().focus();
  const previousTop = await page.evaluate(() => scrollY);
  await key("Enter");
  await loc("#editorTitle").waitFor();
  await page.goBack();
  await see("Добавить товар");
  assert.equal(await page.evaluate(() => scrollY), previousTop);
  assert.equal(await loc("tbody input:checked").count(), 1);
  assert.equal(await loc('select[aria-label="Фабрика"]').inputValue(), "mgs");
  await click("Снять выделение");
  await click("Сбросить");
  await search("___не найдено");
  await see("Ничего не найдено");
  await click("Сбросить фильтры");
  await click("Добавить товар");
  await click("Опубликовать");
  await see("Введите название.");
  await loc("#name:focus").waitFor();
  await fill("#name", name);
  await choose("#category", "beds");
  await choose("#factory", "mgs");
  await fill("#sku", "lr-160");
  await click("Сохранить черновик");
  await see("У этой фабрики уже есть товар с таким артикулом.");
  await fill("#sku", sku);
  await click("Сохранить черновик");
  await see("Черновик сохранён");
  assert.equal(await get(sku), undefined);
  await page.getByLabel("Спальное место, см").fill("180 × 200");
  await choose("#category", "tables");
  await page.getByLabel("Раздвижной стол").check();
  await page.getByLabel("Длина в разложенном виде, см").fill("270");
  await choose("#category", "beds");
  assert.equal(
    await page.getByLabel("Спальное место, см").inputValue(),
    "180 × 200",
  );
  await click("Добавить фабрику");
  await fill("dialog input:not([type=checkbox])", "Учебная");
  await click("Сохранить");
  await loc("dialog").waitFor({ state: "hidden" });
  assert.equal(await loc("#name").inputValue(), name);
  await choose("#factory", "mgs");
  await loc(".photos input").setInputFiles([
    "public/0.jpg",
    "public/bedroom.webp",
    "public/6.jpg",
    "package.json",
  ]);
  await see("Пропустить");
  await click("Пропустить");
  await click("Сделать обложкой фото 2");
  await click("Раньше · фото 2");
  await fill("#amount", "52 900,75");
  await fill("#description", "Три варианта отделки, деревянные ножки.");
  await resize(sizes[3]);
  await loc(".photos").evaluate((el) =>
    el.closest("section").scrollIntoView({ block: "start" }),
  );
  await snap("photos", sizes[3]);
  await click("Предпросмотр");
  await see("Три варианта отделки, деревянные ножки.");
  await snap("preview", sizes[3]);
  await key("Escape");
  assert.equal(await loc("#amount").inputValue(), "52 900,75");
  await page.route("**/api/change", (route) => route.abort(), { times: 1 });
  await click("Опубликовать");
  await loc(".toast .error").waitFor();
  assert.equal(await get(sku), undefined);
  assert.equal(await loc(".shot").count(), 3);
  await click("Закрыть ошибку");
  await click("Опубликовать");
  await see("Товар опубликован");
  await resize(sizes[0]);
  const created = await get(sku);
  assert.equal(created.amount, 5290075);
  assert.equal(created.photos.length, 3);
  assert.equal(created.photos[0], created.cover);
  assert(!Object.hasOwn(created.specs, "Длина в разложенном виде, см"));
  const path = "/catalog/?model=" + created.id;
  const shop = await ctx.newPage();
  await go(path, shop);
  await shop.locator(".productCard").waitFor();
  assert.equal(
    await loc("aside .productCard").innerText(),
    await shop.locator(".productCard").innerText(),
  );
  await click("Уточнить модель", shop);
  assert((await shop.locator("dialog").innerText()).includes(sku));
  await shop.keyboard.press("Escape");
  await fill("#name", "Рабочая правка");
  assert.equal((await get(sku)).name, name);
  page.once("dialog", (d) => d.dismiss());
  await back();
  await fill("#name", name);
  await back();
  await search(sku);
  await snap("long", sizes[3]);
  assert.equal(await loc("tbody tr").count(), 1);
  await resize(sizes[0]);
  await go("/fabriki/mgs/", shop);
  await shop.locator("[data-factory]").click();
  await see(name, shop);
  await shop.close();
  console.log("Черновик, проверка, фото, карточка и фабрика");
  await stop();
  host = await serve(home, { port: 0, demo: true });
  await login(false);
  const restored = await get(sku);
  assert.deepEqual(restored, created);
  for (const id of created.photos)
    assert.equal(
      (await ctx.request.get(host.url + "/api/photo/" + id)).status(),
      200,
    );
  await search(sku);
  await loc(".editPrice").focus();
  await key("Enter");
  await fill(".quick input", "0");
  await key("Enter");
  await loc(".quick [role=alert]").waitFor();
  await fill(".quick input", "54 000");
  await key("Escape");
  await loc(".editPrice:focus").waitFor();
  assert.equal((await get(sku)).amount, 5290075);
  await key("Enter");
  await fill(".quick input", "54 000");
  await key("Enter");
  await loc(".quick").waitFor({ state: "hidden" });
  assert.equal((await get(sku)).amount, 5400000);
  await loc(".modelName").focus();
  await key("Enter");
  await see("Обновить на сайте");
  await key("Escape");
  await see("Добавить товар");
  assert.equal(await loc(".finder input").inputValue(), sku);
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    "edit-" + created.id,
  );
  await search("");
  const pick = async () => {
    for (const i of [0, 2, 4]) await loc("tbody input").nth(i).check();
  };
  await pick();
  await click("Изменить цены");
  await fill("#bulk-0", "55500");
  await fill("#bulk-1", "0");
  await click("Проверить (2)");
  await loc(".bulkRow .error").waitFor();
  await fill("#bulk-1", "142500");
  await click("Проверить (2)");
  const other = await ctx.newPage();
  await go("/admin/", other);
  await other.locator("#price-LN-01").click();
  await other.locator(".quick input").fill("133500");
  await click("Сохранить цену", other);
  await other.locator(".quick").waitFor({ state: "hidden" });
  await click("Сохранить цены (2)");
  await see("Закрыть и обновить список");
  assert.equal((await get(sku)).amount, 5400000);
  assert.equal((await get("LN-01")).amount, 13350000);
  await other.close();
  await click("Закрыть и обновить список");
  await page.getByText("от 133 500 ₽", { exact: false }).first().waitFor();
  await click("Изменить цены");
  await fill("#bulk-0", "55500");
  await fill("#bulk-1", "142500");
  await click("Проверить (2)");
  await click("Сохранить цены (2)");
  await see("Цены сохранены · 2");
  assert.equal((await get(sku)).amount, 5550000);
  assert.equal((await get("LN-01")).amount, 14250000);
  assert.equal((await get("LN-01")).mode, "from");
  assert.equal((await get("SL-04")).amount, null);
  console.log(
    "Перезапуск, клавиатура, одиночная правка, конфликт, массовая правка",
  );
  await search(sku);
  const menu = (id) => loc("#more-" + id).click();
  await menu(created.id);
  await click("Создать копию");
  await see("Копия сохранена в черновиках");
  const copy = (await admin()).products[0];
  assert.equal(copy.sku, "");
  assert.equal(copy.status, "draft");
  assert.notEqual(copy.id, created.id);
  await back();
  await search("копия");
  await menu(copy.id);
  await click("В архив");
  await click("В архив");
  await loc("dialog").waitFor({ state: "hidden" });
  await menu(copy.id);
  await click("Восстановить в черновик");
  await loc("dialog").waitFor({ state: "hidden" });
  assert.equal((await admin()).products[0].status, "draft");
  await menu(copy.id);
  await click("В архив");
  await click("В архив");
  await loc("dialog").waitFor({ state: "hidden" });
  await menu(copy.id);
  await click("Удалить навсегда");
  await click("Удалить товар");
  await see("Товар удалён");
  assert.equal(
    (await ctx.request.get(host.url + "/api/photo/" + created.cover)).status(),
    200,
  );
  await search(sku);
  await menu(created.id);
  await click("Скрыть с витрины");
  await loc("dialog").waitFor({ state: "hidden" });
  assert.equal(await get(sku), undefined);
  assert.equal(
    (await ctx.request.get(host.url + "/api/photo/" + created.cover)).status(),
    404,
  );
  const visitor = await ctx.newPage();
  assert.equal((await go(path, visitor)).status(), 404);
  await see("Модель недоступна", visitor);
  await menu(created.id);
  await click("Вернуть на витрину");
  await loc("dialog").waitFor({ state: "hidden" });
  assert.equal((await get(sku)).name, name);
  console.log(
    "Копия, архив, восстановление, удаление, скрытие и прямая ссылка",
  );
  await click("Категории");
  await click("Изменить Кровати");
  await loc("dialog input[type=checkbox]").uncheck();
  await click("Сохранить");
  await loc("dialog").waitFor({ state: "hidden" });
  assert.equal(await get(sku), undefined);
  await click("Удалить Кровати");
  await click("Удалить");
  await see("Сначала перенесите связанные товары и акции.");
  await key("Escape");
  await click("Изменить Кровати");
  await loc("dialog input[type=checkbox]").check();
  await click("Сохранить");
  await loc("dialog").waitFor({ state: "hidden" });
  assert.equal((await get(sku)).sku, sku);
  await click("Фабрики");
  await click("Выше · Учебная");
  await see("Порядок сохранён");
  assert.equal((await admin()).factories[1].name, "Учебная");
  await click("Акции");
  await click("Добавить акцию");
  await loc("dialog input").first().fill("Бесплатный подбор");
  await fill("dialog textarea", "Подбор цвета для выбранной модели");
  await loc("dialog select").first().selectOption("products");
  await loc(".pickList label")
    .filter({ hasText: sku })
    .locator("input")
    .check();
  await page.getByLabel("Показывать в указанные дни").check();
  await click("Сохранить акцию");
  await loc("dialog").waitFor({ state: "hidden" });
  await go(path, visitor);
  await see("Бесплатный подбор", visitor);
  assert.equal((await get(sku)).amount, 5550000);
  await loc(".entry")
    .filter({ hasText: "Бесплатный подбор" })
    .getByText("Снять с показа")
    .click();
  await see("Бесплатный подбор · Снята с показа");
  assert(!(await pub()).offers.some((x) => x.name === "Бесплатный подбор"));
  await go("/fabriki/renessans/", visitor);
  await visitor.locator("[data-factory]").click();
  await see("Кухня «Линия»", visitor);
  assert.equal(
    await visitor.locator(".tile").filter({ hasText: name }).count(),
    0,
  );
  await go("/catalog/?model=LN-01", visitor);
  await click("Обсудить проект", visitor);
  assert((await visitor.locator("dialog").innerText()).includes("LN-01"));
  await go("/podhod/", visitor);
  await visitor.locator("h1").waitFor();
  await go("/#model", visitor);
  await visitor.locator("#canvas canvas").waitFor({ timeout: 15000 });
  await visitor.locator("#views button").nth(1).click();
  await visitor
    .locator("#views button.active")
    .filter({ hasText: "Мойка" })
    .waitFor();
  await visitor.locator("#model [data-calc]").click();
  const old = await visitor.locator("#total").innerText();
  await visitor.locator("#meters").focus();
  await visitor.keyboard.press("ArrowRight");
  assert.notEqual(await visitor.locator("#total").innerText(), old);
  await visitor.keyboard.press("Escape");
  await visitor.locator("#origin").click();
  await visitor.locator("#gallery[open]").waitFor();
  await visitor.close();
  console.log("Категории, фабрики, акция, калькулятор, галерея, 3D");
  await click("Товары");
  await page.route("**/api/admin", (route) => route.abort(), { times: 1 });
  await page.reload();
  await see("Не удалось загрузить товары");
  await click("Повторить");
  await see("Добавить товар");
  await click("Выйти");
  await see("Вход в каталог");
  assert.equal((await ctx.request.get(host.url + "/api/admin")).status(), 401);
  console.log("Выход и защита данных");
  assert.deepEqual(issues, []);
} catch (e) {
  console.log(page.url(), (await loc("body").innerText()).slice(-900));
  await page.screenshot({ path: "artifacts/error.png" });
  throw e;
} finally {
  await browser.close();
  await stop();
  await rm(home, { recursive: true, force: true });
}
