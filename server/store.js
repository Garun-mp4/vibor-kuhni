import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { imageStore } from "./photos.js";
import {
  visible,
  info,
  phase,
  applies,
  normalized,
  byId,
  errors,
  validPrice,
  maxPhotos,
  templates,
  specNames,
  units,
  modes,
  emptyProduct,
} from "../catalog/model.js";

export function check(
  ok,
  message = "Проверьте заполненные поля.",
  status = 422,
  field,
) {
  if (!ok) throw Object.assign(new Error(message), { status, field });
}
const current = (ok) =>
  check(
    ok,
    "Данные изменились в другой вкладке. Ничего не записано. Обновите данные и повторите правку.",
    409,
  );
const str = (v, max = 160) => typeof v === "string" && v.length <= max;
const date = (s) =>
  str(s, 10) &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
const unique = (a) => Array.isArray(a) && new Set(a).size === a.length;
const clean = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));
function product(db, entry, images) {
  const p = clean(entry, Object.keys(emptyProduct()));
  for (const key of [
    "name",
    "sku",
    "category",
    "factory",
    "contents",
    "description",
  ]) {
    check(str(p[key], ["contents", "description"].includes(key) ? 5000 : 160));
    p[key] = p[key].trim();
  }
  check(
    (!p.category || byId(db.categories, p.category)) &&
      (!p.factory || byId(db.factories, p.factory)),
    "Проверьте категорию и фабрику.",
  );
  check(typeof p.custom === "boolean" && typeof p.extendable === "boolean");
  check(
    Object.hasOwn(modes, p.mode) &&
      units.includes(p.unit) &&
      (p.mode !== "request" || p.amount === null),
  );
  check(
    unique(p.photos) &&
      p.photos.length <= maxPhotos &&
      p.photos.every(images.has) &&
      (p.photos.length ? p.photos.includes(p.cover) : p.cover === ""),
    "Проверьте фотографии.",
    422,
    "photos",
  );
  check(
    p.specs &&
      typeof p.specs === "object" &&
      !Array.isArray(p.specs) &&
      Object.entries(p.specs).every(
        ([k, v]) => Object.values(specNames).flat().includes(k) && str(v, 500),
      ),
  );
  check(
    Array.isArray(p.extras) &&
      p.extras.length <= 40 &&
      p.extras.every(
        (row) =>
          Array.isArray(row) &&
          row.length === 2 &&
          row.every((s) => str(s, 500)),
      ),
  );
  const live = p.status === "live";
  const issue = Object.entries(errors(db, { ...p, id: entry.id }, live))[0];
  if (issue) check(false, issue[1], 422, issue[0]);
  if (live)
    check(
      !p.extras.some(([k, v]) => !!k.trim() !== !!v.trim()),
      "Укажите параметр и значение либо очистите оба поля.",
      422,
      "extras",
    );
  return p;
}
function offer(db, input, images) {
  const a = clean(input, [
    "name",
    "terms",
    "photo",
    "category",
    "products",
    "enabled",
    "start",
    "end",
  ]);
  check(
    str(a.name) && a.name.trim() && str(a.terms, 5000) && a.terms.trim(),
    "Заполните заголовок и условия.",
  );
  check(
    date(a.start) && date(a.end) && a.start <= a.end,
    "Проверьте даты начала и окончания.",
  );
  check(
    typeof a.enabled === "boolean" && (a.photo === "" || images.has(a.photo)),
  );
  check(
    unique(a.products) &&
      (a.category
        ? byId(db.categories, a.category) && !a.products.length
        : a.category === "" &&
          a.products.length &&
          a.products.every((id) => byId(db.products, id))),
    "Выберите категорию или товары.",
  );
  return a;
}
function publicView(db) {
  const products = db.products
    .filter((p) => visible(db, p))
    .map(({ version, ...p }) => ({ ...p, specs: clean(p.specs, info(db, p)) }));
  const offers = db.offers
    .filter(
      (a) => phase(a) === "Действует" && products.some((p) => applies(a, p)),
    )
    .map(({ version, ...a }) => ({
      ...a,
      products: a.products.filter((id) => byId(products, id)),
    }));
  const shown = (arr) =>
    arr.filter((x) => x.visible).map(({ version, ...x }) => x);
  return {
    products,
    offers,
    factories: shown(db.factories),
    categories: shown(db.categories),
    demo: db.demo,
  };
}

const directories = {
  categories: [
    ["beds", "Кровати", "bed"],
    ["kitchens", "Кухни", "kitchen"],
    ["tables", "Столы", "table"],
    ["wardrobes", "Шкафы", "other"],
    ["sofas", "Диваны", "other"],
  ].map(([id, name, template]) => ({ id, name, template, visible: true })),
  factories: [
    { id: "mgs", name: "МГС", visible: true },
    { id: "renessans", name: "Ренессанс", visible: true },
  ],
};

export async function openStore(home, fixtures) {
  const images = imageStore(home);
  const sql = new DatabaseSync(join(home, "catalog.sqlite"));
  sql.exec(
    "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS items(kind TEXT,id TEXT,version INTEGER,position INTEGER,body TEXT,PRIMARY KEY(kind,id)); CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT)",
  );
  const setting = (k) =>
    sql.prepare("SELECT value FROM settings WHERE key=?").get(k)?.value;
  const init = (k, v) =>
    sql.prepare("INSERT INTO settings VALUES(?,?)").run(k, v);
  function transaction(fn) {
    sql.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      sql.exec("COMMIT");
      return result;
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  }
  function save(
    kind,
    { id = randomUUID(), version = 0, ...data },
    position = null,
  ) {
    sql
      .prepare(
        "INSERT INTO items VALUES(?,?,?,COALESCE(?,(SELECT COALESCE(MAX(position),0)+1 FROM items WHERE kind=?)),?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body,version=excluded.version,position=COALESCE(?,items.position)",
      )
      .run(
        kind,
        id,
        version + 1,
        position,
        kind,
        JSON.stringify(data),
        position,
      );
    return id;
  }
  if (!setting("initialized")) {
    const seed = fixtures ? await fixtures(images) : {};
    transaction(() => {
      init("initialized", "yes");
      for (const [kind, rows] of Object.entries({ ...directories, ...seed }))
        rows.forEach((row, i) => save(kind, row, kind === "products" ? -i : i));
    });
  }
  function read() {
    const db = {
      products: [],
      categories: [],
      factories: [],
      offers: [],
      demo: Boolean(fixtures),
    };
    for (const row of sql
      .prepare(
        "SELECT * FROM items ORDER BY CASE WHEN kind IN ('offers','products') THEN -position ELSE position END",
      )
      .all()) {
      db[row.kind].push({
        ...JSON.parse(row.body),
        version: row.version,
        id: row.id,
      });
    }
    return db;
  }
  function change({ action, kind, entry, rows, order }) {
    const db = read();
    if (action === "prices") {
      check(
        Array.isArray(rows) && rows.length && unique(rows.map((r) => r?.id)),
      );
      for (const { id, version, amount } of rows) {
        const p = byId(db.products, id);
        current(p && p.version === version);
        check(
          p.mode !== "request" && p.status !== "archive" && validPrice(amount),
          "Проверьте новые цены.",
        );
        if (p.amount !== amount) save("products", { ...p, amount });
      }
      return;
    }
    const list = db[kind];
    check(Array.isArray(list) && entry && typeof entry === "object");
    const { id, version } = entry;
    const old = byId(list, id);
    current(
      id === undefined ? version === undefined : old && version === old.version,
    );
    const write = (data) => save(kind, { ...data, id, version });
    if (kind === "products") {
      if (action === "copy") {
        check(old);
        const { id, version, ...rest } = old;
        return save(kind, {
          ...rest,
          status: "draft",
          sku: "",
          name: (rest.name.slice(0, 149) + " (копия)").trim(),
        });
      }
      if (action === "save") {
        const allowed = {
          draft: ["draft", "live", "archive"],
          hidden: ["hidden", "live", "archive"],
          live: ["live", "hidden", "archive"],
          archive: ["draft"],
        };
        check(
          old
            ? allowed[old.status].includes(entry.status)
            : ["draft", "live"].includes(entry.status),
          "Недопустимый переход статуса.",
        );
        if (old?.status === "archive" || entry.status === "archive")
          return write({ ...old, status: entry.status });
        return write(product(db, entry, images));
      }
      check(old?.status === "archive", "Сначала перенесите товар в архив.");
      check(
        !db.offers.some((a) => a.products.includes(id)),
        "Сначала уберите товар из связанных акций.",
      );
    } else if (kind === "offers") {
      if (action === "save") return write(offer(db, entry, images));
    } else {
      const key = kind === "categories" ? "category" : "factory";
      const linked = db.products.some((p) => p[key] === id);
      if (action === "move") {
        const i = list.findIndex((x) => x.id === id);
        current(old && order === JSON.stringify(list.map((x) => x.id)));
        check([1, -1].includes(entry.step) && list[i + entry.step]);
        const [item] = list.splice(i, 1);
        list.splice(i + entry.step, 0, item);
        const stmt = sql.prepare(
          "UPDATE items SET position=? WHERE kind=? AND id=?",
        );
        list.forEach((x, index) => stmt.run(index, kind, x.id));
        return id;
      }
      if (action === "save") {
        check(
          str(entry.name, 80) &&
            entry.name.trim() &&
            typeof entry.visible === "boolean",
          "Укажите название.",
        );
        const name = entry.name.trim();
        check(
          !list.some(
            (x) => x.id !== id && normalized(name) === normalized(x.name),
          ),
          "Такое название уже есть.",
        );
        if (key === "category") {
          check(Object.hasOwn(templates, entry.template));
          check(
            !linked || old.template === entry.template,
            "Нельзя сменить шаблон категории со связанными товарами.",
          );
        }
        return write({
          name,
          visible: entry.visible,
          template: key === "category" ? entry.template : undefined,
        });
      }
      check(
        !linked &&
          !(key === "category" && db.offers.some((a) => a.category === id)),
        "Сначала перенесите связанные товары и акции.",
      );
    }
    check(action === "delete" && old);
    sql.prepare("DELETE FROM items WHERE kind=? AND id=?").run(kind, id);
  }
  return {
    images,
    setting,
    saveAccount(previous, account) {
      transaction(() => {
        current(setting("account") === previous);
        sql
          .prepare("INSERT OR REPLACE INTO settings VALUES('account', ?)")
          .run(JSON.stringify(account));
      });
    },
    read,
    public: () => publicView(read()),
    change: (data) => transaction(() => ({ id: change(data), db: read() })),
    close: () => sql.close(),
  };
}
