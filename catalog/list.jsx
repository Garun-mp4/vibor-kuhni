import React, { useState, useLayoutEffect } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Card, Filter, Finder, choices } from "./ui";
import { byId, normalized } from "./model";
import { factoryUrl, discuss } from "./contact";
import { Tile, Demo, activeCategories } from "./selection";

export function Detail({ db, params }) {
  const p = byId(db.products, params.get("model"));
  const filters = new URLSearchParams(params);
  filters.delete("model");
  const back = "/catalog/" + (filters.size ? "?" + filters : "");
  const more =
    p &&
    db.products
      .filter((x) => x.category === p.category && x.id !== p.id)
      .slice(0, 3);
  return (
    <>
      <div className="row crumbs">
        <a className="more" href={back + (p ? "#return-" + p.id : "")}>
          <ArrowLeft />
          Каталог
        </a>
        <Demo db={db} />
      </div>
      {p ? (
        <>
          <Card db={db} p={p} />
          {more.length > 0 && (
            <section className="similar">
              <h2>Другие модели</h2>
              <div className="tiles">
                {more.map((x) => (
                  <Tile db={db} key={x.id} p={x} />
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="empty">
          <h1>Модель недоступна</h1>
          <a className="more" href="/catalog/">
            Смотреть все модели
          </a>
        </div>
      )}
      {p && byId(db.categories, p.category)?.template === "kitchen" && (
        <KitchenTools />
      )}
    </>
  );
}
function KitchenTools() {
  return (
    <a className="more kitchenTools" href="/#model">
      Кухня в 3D и расчёт по размерам <ArrowUpRight />
    </a>
  );
}
const kinds = { "": "Все модели", standard: "Стандартные", custom: "На заказ" };
const sorts = {
  "": "Сортировка",
  asc: "Сначала дешевле",
  desc: "Сначала дороже",
};
export function List({ db, params }) {
  const [filters, set] = useState(params);
  const { factory, category, q = "", kind, sort } = Object.fromEntries(filters);
  const label = (map, key) => (Object.hasOwn(map, key) ? map[key] : undefined);
  const chosen = byId(db.factories, factory);
  const section = byId(db.categories, category);
  const found = db.products.filter(
    (p) =>
      (!factory || factory === p.factory) &&
      (!category || category === p.category) &&
      (!kind || p.custom === (kind === "custom")) &&
      normalized(p.name + " " + p.sku).includes(normalized(q)),
  );
  if (sort)
    found.sort((a, b) =>
      a.amount === null || b.amount === null
        ? Number(a.amount === null) - Number(b.amount === null)
        : (sort === "asc" ? 1 : -1) * (a.amount - b.amount),
    );
  function update(key, value) {
    const next = key ? new URLSearchParams(filters) : new URLSearchParams();
    if (value) next.set(key, value);
    else if (key) next.delete(key);
    history.replaceState(null, "", "/catalog/" + (next.size ? "?" + next : ""));
    set(next);
  }
  function remember(e) {
    const item = e.currentTarget.dataset.item;
    const state = { item, top: window.scrollY };
    history.replaceState(state, "");
    try {
      sessionStorage.setItem(
        "return:" + location.search,
        JSON.stringify(state),
      );
    } catch {}
  }
  useLayoutEffect(() => {
    const hash = location.hash.startsWith("#return-") && location.hash.slice(8);
    let state = history.state;
    if (hash) {
      try {
        const saved = JSON.parse(
          sessionStorage.getItem("return:" + location.search),
        );
        if (saved?.item === hash) state = saved;
      } catch {}
      history.replaceState(state, "", location.pathname + location.search);
    }
    if (!state) return;
    const el = document.querySelector(
      '[data-item="' + CSS.escape(state.item) + '"]',
    );
    if (!el) return;
    el.focus({ preventScroll: true });
    window.scrollTo({ top: state.top, behavior: "instant" });
  }, []);
  const pick = (key, label, options) => (
    <Filter
      label={label}
      options={options}
      value={filters.get(key) || ""}
      onChange={(v) => update(key, v)}
    />
  );
  const names = choices(activeCategories(db), "Все категории");
  const partners = choices(db.factories, "Все фабрики");
  const active = [
    category && (label(names, category) || "Категория недоступна"),
    factory && (label(partners, factory) || "Фабрика недоступна"),
    label(kinds, kind),
    label(sorts, sort),
  ].filter(Boolean);
  return (
    <>
      <div className="row">
        <h1>{section?.name || chosen?.name || "Каталог мебели"}</h1>
        <Demo db={db} />
      </div>
      {(db.products.length > 0 || filters.size > 0) && (
        <>
          <div className="filters">
            <Finder value={q} onChange={(v) => update("q", v)} />
            {pick("category", "Категория", names)}
            {pick("factory", "Фабрика", partners)}
            {pick("kind", "Тип модели", kinds)}
            {pick("sort", "Сортировка", sorts)}
          </div>
          <div className="results">
            <span role="status">Найдено моделей — {found.length}</span>
            {!!filters.size && (
              <button onClick={() => update()}>Сбросить</button>
            )}
            {chosen && factoryUrl(factory).startsWith("/fabriki/") && (
              <a className="more" href={factoryUrl(factory)}>
                О фабрике <ArrowUpRight />
              </a>
            )}
          </div>
          {!!active.length && (
            <div className="applied">{active.join(" · ")}</div>
          )}
        </>
      )}
      {found.length ? (
        <div className="tiles">
          {found.map((p) => (
            <Tile
              key={p.id}
              db={db}
              p={p}
              query={filters.toString()}
              remember={remember}
            />
          ))}
        </div>
      ) : (
        <section className="empty">
          <h2>
            {db.products.length ? "Ничего не найдено" : "Каталог пока пуст"}
          </h2>
          <p>
            Расскажите, что ищете. Поможем подобрать мебель по размерам и
            бюджету.
          </p>
          <div className="buttons">
            {!!filters.size && (
              <button className="more" onClick={() => update()}>
                Сбросить фильтры
              </button>
            )}
            <button
              className="pill dark"
              onClick={() => discuss(chosen ? { factory } : {})}
            >
              Подобрать мебель
            </button>
          </div>
        </section>
      )}
      {section?.template === "kitchen" && <KitchenTools />}
    </>
  );
}
