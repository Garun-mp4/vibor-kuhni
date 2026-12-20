import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "../server/http.js";
import { examplesFor } from "./fixtures.js";

const home = await mkdtemp(join(tmpdir(), "vk-browser-"));
const password = randomUUID();
const email = "admin@example.ru";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
let host = await serve(home, { port: 0, fixtures: examplesFor });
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
await ctx.route("**/api/reviews", (route) =>
  route.fulfill({
    json: {
      rating: "4,5",
      count: "2 отзыва",
      reviews: [
        { name: "Анна", text: "Первый отзыв", stars: 4 },
        { name: "Иван", text: "Длинный отзыв ".repeat(80), stars: 5 },
      ],
    },
  }),
);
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
  await loc("[name=email]").waitFor();
  if (!process.env.SKIP_SHOTS) {
    for (const size of [sizes[0], sizes[3]])
      await snap(first ? "setup" : "login", size);
    await resize(sizes[0]);
  }
  assert.equal(
    await loc("[name=email]").getAttribute("autocomplete"),
    "username",
  );
  assert.equal(
    await loc("[name=password]").getAttribute("autocomplete"),
    first ? "new-password" : "current-password",
  );
  await fill("[name=email]", email);
  await fill("[name=password]", password);
  assert.equal(await loc(".login input").count(), 2);
  if (first) {
    await click("Сохранить и войти");
  } else {
    await click("Показать пароль");
    assert.equal(await loc("[name=password]").getAttribute("type"), "text");
    await click("Скрыть пароль");
    await fill("[name=email]", "other@example.ru");
    await click("Войти");
    await see("Неверная почта или пароль.");
    await fill("[name=email]", email.toUpperCase());
    await key("Enter");
  }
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
        "dialog[open],.images,.model,.modalInner,.entry,.actions,.filters,tr,.field,.editorGrid,.shop,.tile,.category,.cardBody,.heroPhoto",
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
  await checkSavedReviews();
  await checkHeader();
  if (!process.env.SKIP_SHOTS) await publicShots();
  await publicPaths();
  await emptyShop();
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
  await ctx.clearCookies();
  await click("Сохранить черновик");
  await loc(".reauth[open]").waitFor();
  await key("Escape");
  await fill("[name=email]", email);
  await fill("[name=password]", password);
  await click("Войти");
  await loc(".reauth").waitFor({ state: "detached" });
  assert.equal(await loc("#name").inputValue(), name);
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
  await shop.setViewportSize({ width: 360, height: 800 });
  if (!process.env.SKIP_SHOTS)
    await shop.screenshot({ path: "artifacts/public-long-360.png" });
  await click("Уточнить модель", page);
  assert.equal(await loc("dialog.inquiry a").count(), 0);
  await key("Escape");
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
  host = await serve(home, { port: 0, fixtures: examplesFor });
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
  await loc(".editPrice:focus").waitFor();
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
  await click("Обсудить параметры", visitor);
  assert.match(
    await visitor.locator(".message").innerText(),
    /прямая.*3,1 м.*ЛДСП/,
  );
  assert.doesNotMatch(await visitor.locator(".message").innerText(), /₽/);
  await visitor.keyboard.press("Escape");
  await visitor.locator("#origin").click();
  await visitor.locator("#gallery[open]").waitFor();
  await visitor.keyboard.press("ArrowRight");
  assert.match(await visitor.locator("#gallery span").innerText(), /2 \/ 2/);
  await visitor.close();
  console.log("Категории, фабрики, акция, калькулятор, галерея, 3D");
  await click("Товары");
  await page.route("**/api/admin", (route) => route.abort(), { times: 1 });
  await page.reload();
  await see("Не удалось загрузить товары");
  await click("Повторить");
  await see("Добавить товар");
  await publicChanges();
  const secondTab = await ctx.newPage();
  await go("/admin/", secondTab);
  await see("Добавить товар", secondTab);
  await click("Выйти");
  await see("Вход в каталог");
  await secondTab.locator(".reauth[open]").waitFor();
  await secondTab.close();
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
async function checkSavedReviews() {
  await page.emulateMedia({ reducedMotion: "reduce" });
  page.setDefaultTimeout(20000);
  for (const [size, response] of [
    [sizes[0], { status: 404 }],
    [sizes[2], { contentType: "text/html", body: "<html></html>" }],
    [sizes[3], { json: { rating: "4,3", reviews: [] } }],
  ]) {
    await resize(size);
    await page.route("**/api/reviews", (route) => route.fulfill(response), {
      times: 1,
    });
    await go("/#reviews");
    const author = loc(".review-card strong");
    const initial = await author.innerText();
    assert.ok(initial.trim());
    await click("Следующий отзыв");
    assert.notEqual(await author.innerText(), initial);
    await click("Предыдущий отзыв");
    assert.equal(await author.innerText(), initial);
  }
  page.setDefaultTimeout(5000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
}
async function checkHeader() {
  const scroll = async (top, visible) => {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), top);
    await page.waitForFunction((visible) => {
      const rect = document.querySelector("header").getBoundingClientRect();
      return visible ? rect.top === 0 : rect.bottom <= 0;
    }, visible);
  };
  for (const [path, size] of [
    ["/", sizes[2]],
    ["/catalog/", sizes[0]],
  ]) {
    await resize(size);
    await go(path);
    await loc(".categories, .tile").first().waitFor();
    await scroll(0, true);
    await scroll(540, false);
    await scroll(510, true);
    if (path === "/") {
      await click("Меню");
      await scroll(720, true);
      await loc("nav").waitFor();
      await loc('nav a[href="/#projects"]').click();
      await loc("nav").waitFor({ state: "hidden" });
    } else {
      await scroll(640, false);
      await key("Tab");
      await loc("header .brand:focus-visible").waitFor();
      await scroll(640, true);
    }
    await scroll(0, true);
  }
}
async function publicShots() {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [name, path, selector] of [
    ["home", "/", ".categories"],
    ["sections", "/#selection", ".categories"],
    ["about", "/#about", ".finishes"],
    ["projects", "/#projects", "#works button"],
    ["catalog", "/catalog/", ".tile"],
    ["model", "/catalog/?model=LR-160", ".cardBody"],
    ["kitchen", "/catalog/?model=LN-01", ".film"],
    ["wardrobe", "/catalog/?model=SL-04", ".heroPhoto"],
  ]) {
    await go(path);
    await loc(selector).first().waitFor();
    for (const size of sizes) {
      await resize(size);
      if (path.startsWith("/#"))
        await loc(path.slice(1)).evaluate((el) =>
          el.scrollIntoView({ behavior: "instant" }),
        );
      await snap("public-" + name, size);
      assert.equal(await loc(".missing").count(), 0);
      assert.equal(await loc("h1").count(), 1);
    }
  }
  await resize(sizes[0]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  console.log("32 снимка публичных страниц", JSON.stringify(issues));
}
async function swipeLeft(locator) {
  await locator.evaluate((el) => {
    const touch = (clientX) =>
      new Touch({ identifier: 1, target: el, clientX, clientY: 100 });
    el.dispatchEvent(
      new TouchEvent("touchstart", { bubbles: true, touches: [touch(220)] }),
    );
    el.dispatchEvent(
      new TouchEvent("touchend", {
        bubbles: true,
        changedTouches: [touch(60)],
      }),
    );
  });
}
async function publicPaths() {
  const p = await ctx.newPage();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.setViewportSize({ width: 360, height: 800 });
  const l = (s) => p.locator(s);
  const visit = async (path) => go(path, p);
  const noLeaks = [];
  p.on("request", (r) => {
    if (/api\/admin|private|admin\/index/.test(r.url())) noLeaks.push(r.url());
  });
  const check = async () => {
    assert.equal(await l("h1").count(), 1);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      p.viewportSize().width,
    );
    assert.equal(
      await l("meta[name=robots]").getAttribute("content"),
      "noindex,nofollow",
    );
  };
  await visit("/");
  await l(".categories").waitFor();
  await check();
  await see("Первый отзыв", p);
  assert.equal(await l("#reviews iframe:visible").count(), 0);
  await click("Следующий отзыв", p);
  await see("Иван", p);
  await check();
  assert(
    await l(".review-card p").evaluate(
      (el) =>
        el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth,
    ),
  );
  await click("Предыдущий отзыв", p);
  await see("Первый отзыв", p);
  await p.evaluate(() => scrollTo(0, 0));
  assert.equal(await l(".category").count(), 4);
  assert(
    !/Новая обивка|Планировка кухни|Пудра|Модуль|Светлан|2017/.test(
      await l("body").innerText(),
    ),
  );
  assert(await l("video").evaluate((video) => video.paused));
  await click("Воспроизвести видео", p);
  await click("Пауза", p);
  await click("Меню", p);
  await l("nav").waitFor();
  await p.keyboard.press("Escape");
  await l("nav").waitFor({ state: "hidden" });
  await click("Обставить квартиру", p);
  assert.match(await l(".message").innerText(), /обставить квартиру/);
  assert.match(
    decodeURIComponent(await l('dialog a[href^="https"]').getAttribute("href")),
    /обставить квартиру/,
  );
  await p.keyboard.press("Escape");
  await click("Комнату", p);
  await l('.scenery img[src="/bedroom.webp"][aria-hidden="false"]').waitFor();
  await click("Обсудить комнату", p);
  assert.match(await l(".message").innerText(), /одной комнаты/);
  await p.keyboard.press("Escape");
  await click("Один предмет", p);
  await l("#scope-detail a").waitFor();
  await l('.scenery img[src$="/table.webp"][aria-hidden="false"]').waitFor();
  await click("Материалы", p);
  await l(
    '.finishes img[src$="/materials.webp"][aria-hidden="false"]',
  ).waitFor();
  assert.equal(await btn("Материалы", p).getAttribute("aria-pressed"), "true");
  await click("Интерьер", p);
  await l('.finishes img[src$="/marble.webp"][aria-hidden="false"]').waitFor();
  await click("Фото этой кухни", p);
  await l('#gallery[open] img[src="/16.jpg"]').waitFor();
  await swipeLeft(l("#gallery img"));
  await l('#gallery img[src="/15.jpg"]').waitFor();
  await p.keyboard.press("Escape");
  await check();
  await l(".category").filter({ hasText: "Кровати" }).click();
  await l(".tile").first().waitFor();
  assert.match(p.url(), /category=beds/);
  await check();
  assert.equal(await l(".tile").count(), 1);
  await l(".tile").click();
  await see("Кровать «Лира»", p);
  await check();
  assert.match(await l(".offer").innerText(), /подберём образцы/);
  assert.match(await l("dl").innerText(), /176 × 218 × 105/);
  assert.match(await l("dl").innerText(), /160 × 200/);
  await click("Уточнить модель", p);
  assert.match(
    await l(".message").innerText(),
    /Лира.*МГС.*LR-160.*48\s900\s₽ \/ шт/,
  );
  assert.equal(await l("dialog a").count(), 0);
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: host.url,
  });
  await click("Скопировать текст", p);
  await see("Текст скопирован", p);
  assert.match(
    await p.evaluate(() => navigator.clipboard.readText()),
    /LR-160/,
  );
  await p.keyboard.press("Escape");
  await l(".crumbs a").click();
  await l(".tile:focus").waitFor();
  await click("Сбросить", p);
  const select = (label, v) =>
    l('select[aria-label="' + label + '"]').selectOption(v);
  await select("Тип модели", "standard");
  assert.equal(await l(".tile").count(), 2);
  await select("Тип модели", "custom");
  await select("Фабрика", "renessans");
  await select("Категория", "kitchens");
  await l(".finder input").fill("ln-01");
  assert.equal(await l(".tile").count(), 1);
  assert.match(p.url(), /q=ln-01/);
  await l(".finder input").fill("нет такой модели");
  await see("Ничего не найдено", p);
  await click("Сбросить фильтры", p);
  for (const dir of ["asc", "desc"]) {
    await select("Сортировка", dir);
    const ids = await l(".tile").evaluateAll((nodes) =>
      nodes.map((el) => el.dataset.item),
    );
    const db = await (await ctx.request.get(host.url + "/api/catalog")).json();
    const amounts = ids.map(
      (id) => db.products.find((x) => x.id === id).amount,
    );
    assert.equal(amounts.at(-1), null);
    const sorted = amounts
      .filter((n) => n !== null)
      .sort((a, b) => (dir === "asc" ? a - b : b - a));
    assert.deepEqual(amounts.slice(0, sorted.length), sorted);
  }
  const request = l('[data-item="SL-04"]');
  await request.focus();
  await request.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const top = await p.evaluate(() => scrollY);
  await p.keyboard.press("Enter");
  await l(".cardPrice").waitFor();
  await check();
  assert.match(await l(".cardPrice").innerText(), /По запросу/);
  await click("Обсудить проект", p);
  assert.doesNotMatch(await l(".message").innerText(), /₽|localhost|127\.0/);
  await p.goBack();
  await l('[data-item="SL-04"]:focus').waitFor();
  assert.match(p.url(), /sort=desc/);
  assert.equal(await p.evaluate(() => scrollY), top);
  await visit("/");
  await l("#partners a").filter({ hasText: "Ренессанс" }).click();
  await l("[data-factory]").click();
  await l('[data-item="LN-01"]').click();
  await see("Кухня «Линия»", p);
  await check();
  assert(!(await l(".offer").count()));
  assert.match(await l(".cardPrice").innerText(), /от\s125\s000\s₽.*комплект/);
  await see("Базовая комплектация", p);
  const photo = () => l(".heroPhoto img").getAttribute("src");
  const original = await photo();
  await p.keyboard.press("ArrowRight");
  assert.notEqual(await photo(), original);
  await click("Увеличить фото", p);
  await p.keyboard.press("ArrowLeft");
  assert.equal(await l(".zoom img").getAttribute("src"), original);
  await p.keyboard.press("Escape");
  await swipeLeft(l(".heroPhoto"));
  assert.notEqual(await photo(), original);
  await click("Обсудить проект", p);
  assert.match(
    await l(".message").innerText(),
    /Линия.*Ренессанс.*LN-01.*столешница/s,
  );
  assert.equal(await l("dialog a").count(), 0);
  await p.route("**/api/catalog", (r) => r.abort(), { times: 1 });
  await p.evaluate(() => dispatchEvent(new Event("focus")));
  await see("Каталог временно недоступен", p);
  assert.equal(await l(".cardPrice,dialog").count(), 0);
  await click("Повторить", p);
  await l(".cardPrice").waitFor();
  assert.deepEqual(noLeaks, []);
  await p.close();
  console.log(
    "Путь покупателя, меню, фильтры, возврат, свайп, копирование и сбой API",
  );
}

async function publicChanges() {
  const change = async (kind, entry) => {
    const res = await ctx.request.post(host.url + "/api/change", {
      headers: { origin: host.url, "x-catalog": "local" },
      data: { action: "save", kind, entry },
    });
    assert.equal(res.status(), 200);
    const { id, db } = await res.json();
    return db[kind].find((x) => x.id === id);
  };
  const p = await ctx.newPage();
  const visit = (path) => go(path, p);
  const l = (s) => p.locator(s);
  const refresh = () => p.evaluate(() => dispatchEvent(new Event("focus")));
  const data = await (await ctx.request.get(host.url + "/api/admin")).json();
  let entry = data.products.find((p) => p.sku === "AU-180");
  await p.setViewportSize({ width: 360, height: 800 });
  const views = [
    "/",
    "/catalog/?category=beds",
    "/fabriki/mgs/",
    "/catalog/?model=" + entry.id,
  ];
  async function verify() {
    for (const path of views) {
      await visit(path);
      const item = path.includes("model=")
        ? l(".productCard")
        : l('[data-item="' + entry.id + '"]');
      await item.waitFor();
      assert.match(
        await item.innerText(),
        entry.amount === 5550000 ? /55\s500/ : /61\s200/,
      );
      assert(
        (await item.locator("img").first().getAttribute("src")).includes(
          entry.cover,
        ),
      );
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        360,
      );
    }
  }
  await verify();
  entry = await change("products", {
    ...entry,
    cover: entry.photos[1],
    amount: 6120000,
  });
  await refresh();
  await see("61 200 ₽", p);
  await verify();
  await click("Уточнить модель", p);
  entry = await change("products", { ...entry, status: "hidden" });
  await refresh();
  await see("Модель недоступна", p);
  assert.equal(await l(".productCard,dialog").count(), 0);
  for (const path of views.slice(0, 3)) {
    await visit(path);
    await l(".demo").waitFor();
    assert(!(await l("body").innerText()).includes(entry.name));
  }
  const category = await change("categories", {
    name: "Тумбы",
    template: "other",
    visible: true,
  });
  const factory = await change("factories", {
    name: "Тест партнёра",
    visible: true,
  });
  entry = await change("products", {
    ...entry,
    name: "Тумба <b>Тест</b>",
    category: category.id,
    factory: factory.id,
    status: "live",
    unit: "пог. м",
  });
  await visit("/");
  await l(".category").filter({ hasText: "Тумбы" }).click();
  await see(entry.name, p);
  assert.equal(await l(".tile b").count(), 0);
  assert.match(await l(".tile").innerText(), /пог. м/);
  await visit("/");
  await l("#partners a").filter({ hasText: factory.name }).click();
  await see(entry.name, p);
  assert(p.url().includes("factory=" + factory.id));
  await visit("/fabriki/mgs/");
  await l("[data-factory]").waitFor();
  await change("factories", {
    ...data.factories.find((f) => f.id === "mgs"),
    visible: false,
  });
  await refresh();
  await see("Страница фабрики недоступна", p);
  assert.doesNotMatch(await l("body").innerText(), /МГС/);
  assert.equal(await l(".tile,[data-factory]").count(), 0);
  await visit("/");
  await l(".categories").waitFor();
  assert.equal(await l('a[href*="mgs"]').count(), 0);
  await p.close();
  console.log("Обновление цены и обложки, скрытие, новые категория и фабрика");
}
async function emptyShop() {
  const dir = await mkdtemp(join(tmpdir(), "vk-empty-"));
  const empty = await serve(dir, { port: 0 });
  const p = await ctx.newPage();
  try {
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.goto(empty.url + "/");
    await p.locator("#start button").waitFor();
    assert.equal(await p.locator(".categories,.featured").count(), 0);
    await p.locator("[data-calc]").click();
    assert(!(await p.locator("#total").isVisible()));
    assert.equal(await p.locator("#total").textContent(), "");
    await click("Обсудить параметры", p);
    assert.match(
      await p.locator(".message").innerText(),
      /прямая.*3,0 м.*ЛДСП/,
    );
    await p.goto(empty.url + "/catalog/");
    await see("Каталог пока пуст", p);
    await p.goto(empty.url + "/fabriki/mgs/");
    await click("Обсудить подбор", p);
    assert.equal(await p.locator("[data-factory]").count(), 0);
    assert.match(await p.locator(".message").innerText(), /МГС/);
    const published = await (
      await ctx.request.get(host.url + "/api/catalog")
    ).json();
    await p.route(
      "**/api/catalog",
      (r) => r.fulfill({ json: { ...published, demo: false } }),
      { times: 1 },
    );
    await p.goto(empty.url + "/catalog/?model=LN-01");
    await click("Обсудить проект", p);
    const message = await p.locator(".message").innerText();
    const url = new URL(
      await p.locator('dialog a[href^="https"]').getAttribute("href"),
    );
    assert.equal(url.host, "wa.me");
    assert.equal(url.searchParams.get("text"), message);
    assert.match(message, /Ренессанс.*LN-01.*125\s000/);
    assert.doesNotMatch(message, /localhost|127\.0/);
    await p.locator('dialog a[href^="tel:"]').waitFor();
    await p.route("**/api/catalog", (r) =>
      r.fulfill({ contentType: "text/html", body: "<html></html>" }),
    );
    await p.goto(empty.url + "/");
    await see("Каталог временно недоступен", p);
    await click("Обставить квартиру", p);
    await p.locator('dialog a[href^="tel:"]').waitFor();
  } finally {
    await p.close();
    await new Promise((resolve) => {
      empty.server.close(resolve);
      empty.server.closeAllConnections();
    });
    await rm(dir, { recursive: true, force: true });
  }
  console.log(
    "Пустая база, подбор без моделей, расчёт без ставок, статическая страница",
  );
}
