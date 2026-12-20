import React from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Picture, productUrl } from "./ui";
import { byId, info, price, applies, displayDate } from "./model";
import { factoryUrl, discuss } from "./contact";

export const filterUrl = (key, id) =>
  "/catalog/?" + new URLSearchParams({ [key]: id });
export const activeCategories = (db) =>
  db.categories.filter((c) => db.products.some((p) => p.category === c.id));
const promotions = (db, p) => db.offers.filter((a) => applies(a, p));
export function Demo({ db }) {
  return db.demo ? (
    <small className="demo">Демо · Тестовые модели и цены</small>
  ) : null;
}
function summary(db, p) {
  const template = byId(db.categories, p.category).template;
  const keys = info(db, p);
  if (template === "bed") keys.unshift(...keys.splice(1, 1));
  if (template === "table" && p.extendable) keys.splice(1, 0, keys.pop());
  const specs = keys
    .map((k) => [k, p.specs[k]])
    .concat(p.extras)
    .filter(([k, v]) => k && v);
  return (
    specs
      .slice(0, 2)
      .map(([k, v]) => {
        if (!k.endsWith(", см")) return k === "Планировка" ? v : k + " — " + v;
        const label = k.startsWith("Длина в")
          ? "В разложенном виде"
          : k.slice(0, -4);
        return (
          label +
          " " +
          v.replaceAll(" × ", " × ") +
          (/см$/i.test(v) ? "" : " см")
        );
      })
      .join(" · ") ||
    p.description.split(/[.!?]\s/)[0].replace(/^(.{1,110})\s.+$/su, "$1…")
  );
}
function Cover({ db, p }) {
  return (
    <div
      className="cover"
      data-demo={db.demo}
      data-kind={byId(db.categories, p.category).template}
    >
      <Picture
        id={p.cover}
        small
        alt=""
        loading="lazy"
        onLoad={(e) => {
          const img = e.currentTarget;
          img.classList.toggle(
            "vertical",
            img.naturalHeight > img.naturalWidth * 1.25,
          );
        }}
      />
    </div>
  );
}
function Amount({ p }) {
  return (
    <div className="amount">
      <strong>{price(p)}</strong>
      {p.mode !== "request" && <small> за {p.unit}</small>}
    </div>
  );
}
export function Tile({ db, p, query = "", remember, terms = false }) {
  return (
    <a
      className="tile"
      href={productUrl(p) + (query ? "&" + query : "")}
      data-item={p.id}
      onClick={remember}
    >
      <Cover db={db} p={p} />
      <small>
        {byId(db.factories, p.factory).name} ·{" "}
        {p.custom ? "На заказ" : "Стандартная модель"}
      </small>
      <h3>{p.name}</h3>
      <p>{summary(db, p)}</p>
      <Amount p={p} />
      <div>
        {promotions(db, p).map((a) => (
          <div key={a.id} className="promotion">
            {a.name}
            {terms && (
              <small>
                {a.terms} До {displayDate(a.end)} включительно.
              </small>
            )}
          </div>
        ))}
      </div>
    </a>
  );
}
export function Selection({ db }) {
  const categories = activeCategories(db);
  const covers = categories.map((c) =>
    db.products.find((p) => p.category === c.id),
  );
  const deals = db.products.filter((p) => db.offers.some((a) => applies(a, p)));
  const merged = covers.length <= 6 && deals.every((p) => covers.includes(p));
  const picks = deals.length ? deals : covers.slice(0, 3);
  return (
    <section className="section shopHome">
      <div className="row">
        <h2>Каталог мебели</h2>
        <a className="more" href="/catalog/">
          Весь каталог <ArrowRight />
        </a>
      </div>
      <Demo db={db} />
      <div className="categories">
        {categories.map((c, i) => {
          const p = covers[i];
          return (
            <div key={c.id}>
              <a className="category" href={filterUrl("category", c.id)}>
                <Cover db={db} p={p} />
                <h3>
                  {c.name}
                  <ArrowUpRight />
                </h3>
              </a>
              {merged && (
                <a href={productUrl(p)} className="solo" data-item={p.id}>
                  <span>{p.name}</span>
                  <Amount p={p} />
                </a>
              )}
            </div>
          );
        })}
      </div>
      {merged ? (
        db.offers.map((a) => (
          <div key={a.id} className="dealText">
            <div>
              <h3>{a.name}</h3>
              <p>{a.terms}</p>
              <small>До {displayDate(a.end)} включительно</small>
            </div>
            <div>
              {deals
                .filter((p) => applies(a, p))
                .map((p) => (
                  <a key={p.id} className="more" href={productUrl(p)}>
                    {p.name}
                    <ArrowRight />
                  </a>
                ))}
            </div>
          </div>
        ))
      ) : (
        <div className="featured">
          <h2>{deals.length ? "Предложения" : "Модели из каталога"}</h2>
          <div className="tiles">
            {picks.map((p) => (
              <Tile key={p.id} db={db} p={p} terms />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
export function Partners({ db }) {
  if (!db?.factories.length) return null;
  return (
    <div className="partners">
      <h3>Фабрики-партнёры</h3>
      {db.factories.map((f) => (
        <a key={f.id} href={factoryUrl(f.id)}>
          {f.name} <ArrowRight />
        </a>
      ))}
    </div>
  );
}
export function Factory({ db, id }) {
  const f = byId(db.factories, id);
  if (!f)
    return (
      <div className="empty">
        <h1>Страница фабрики недоступна</h1>
        <a className="more" href="/catalog/">
          Весь каталог <ArrowRight />
        </a>
      </div>
    );
  const rows = db.products.filter((p) => p.factory === id);
  return (
    <>
      <div className="partnerIntro">
        <div>
          <small>Фабрика-партнёр</small>
          <h1>{f.name}</h1>
          <p>
            {id === "mgs"
              ? "Подберём мебель под размеры комнаты. По фото предложим сочетания отделок с полом, стенами и другими предметами."
              : "Пришлите план комнаты или название модели. Уточним у фабрики варианты исполнения и что входит в стоимость."}
          </p>
          <button
            className="pill dark"
            onClick={() => discuss({ factory: id })}
          >
            Обсудить подбор <ArrowUpRight />
          </button>
        </div>
        <figure>
          <img
            src={id === "mgs" ? "/bedroom.webp" : "/dining.webp"}
            alt="Визуализация интерьера"
          />
          <figcaption>Пример интерьера · Визуализация</figcaption>
        </figure>
      </div>
      {rows.length > 0 && (
        <>
          <div className="row">
            <h2>Модели фабрики</h2>
            <a
              className="more"
              data-factory={id}
              href={filterUrl("factory", id)}
            >
              Все модели <ArrowRight />
            </a>
          </div>
          <Demo db={db} />
          <div className="tiles">
            {rows.slice(0, 3).map((p) => (
              <Tile key={p.id} db={db} p={p} query={"factory=" + id} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
