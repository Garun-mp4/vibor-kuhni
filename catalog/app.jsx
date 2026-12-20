import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import {
  Brand,
  Notice,
  api,
  Card,
  Finder,
  Filter,
  choices,
  photo,
  productUrl,
  useTask,
} from "./ui";
import { byId, normalized, price, phase, applies } from "./model";

function Catalog() {
  const params = new URLSearchParams(location.search);
  const [db, set] = useState(null),
    [search, find] = useState(params.get("q") || "");
  const [factory, setFactory] = useState(params.get("factory") || ""),
    [category, setCategory] = useState(params.get("category") || "");
  const { run, error } = useTask();
  const reload = () => run(async () => set(await api("catalog")));
  useEffect(() => {
    reload();
    const refresh = () => {
      if (!document.hidden) reload();
    };
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    const t = setInterval(refresh, 30000);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  const model = params.get("model");
  const filters = new URLSearchParams();
  if (category) filters.set("category", category);
  if (factory) filters.set("factory", factory);
  if (search) filters.set("q", search);
  const back = "/catalog/" + (filters.size ? "?" + filters : "");
  useEffect(() => {
    if (!model) history.replaceState(null, "", back);
  }, [back]);
  const p = db && byId(db.products, model);
  const found = db?.products.filter(
    (p) =>
      (!factory || factory === p.factory) &&
      (!category || category === p.category) &&
      normalized(p.name + " " + p.sku).includes(normalized(search)),
  );
  const chosen = db && byId(db.factories, p?.factory || factory);
  return (
    <>
      <header className="top">
        <div className="wrap between">
          <Brand />
          <a href="/">Главная</a>
        </div>
      </header>
      <main className="wrap store">
        {db?.demo && (
          <small>
            Тестовая витрина · Примеры моделей и цен, условия не согласованы с
            фабриками
          </small>
        )}
        {error ? (
          <Notice error={error} retry={reload} />
        ) : !db ? (
          "Загрузка каталога…"
        ) : model ? (
          <div className="detail stack">
            <div className="between">
              <a className="line" href={back}>
                <ArrowLeft />
                Каталог
              </a>
              {p && (
                <a href={"/catalog/?factory=" + p.factory}>
                  Все модели · {chosen.name}
                </a>
              )}
            </div>
            {p ? <Card db={db} p={p} /> : <h1>Модель недоступна</h1>}
          </div>
        ) : (
          <>
            <div className="pageTitle between">
              <h1>{chosen ? "Мебель · " + chosen.name : "Каталог мебели"}</h1>
              {["mgs", "renessans"].includes(chosen?.id) && (
                <a className="line" href={"/fabriki/" + chosen.id + "/"}>
                  О фабрике <ArrowUpRight />
                </a>
              )}
            </div>
            <div className="filters">
              <Finder value={search} onChange={find} />
              <Filter
                label="Категория"
                options={choices(db.categories, "Все категории")}
                value={category}
                onChange={setCategory}
              />
              <Filter
                label="Фабрика"
                options={choices(db.factories, "Все фабрики")}
                value={factory}
                onChange={setFactory}
              />
              {filters.size > 0 && <a href="/catalog/">Сбросить</a>}
            </div>
            <div className="tiles">
              {found.map((p) => (
                <a
                  href={productUrl(p) + (filters.size ? "&" + filters : "")}
                  key={p.id}
                  className="panel tile"
                >
                  <img src={photo(p.cover, true)} alt="" loading="lazy" />
                  <div>
                    <small>{byId(db.factories, p.factory).name}</small>
                    <h3>{p.name}</h3>
                    {db.offers
                      .filter((a) => phase(a) === "Действует" && applies(a, p))
                      .map((a) => (
                        <small className="promo" key={a.id}>
                          {a.name}
                        </small>
                      ))}
                  </div>
                  <div className="right">
                    <strong>{price(p)}</strong>
                    {p.amount !== null && <small> / {p.unit}</small>}
                  </div>
                </a>
              ))}
            </div>
            {!found.length && (
              <div className="empty panel">
                <h2>
                  {filters.size ? "Ничего не найдено" : "Каталог пока пуст"}
                </h2>
                {!!filters.size && <a href="/catalog/">Сбросить фильтры</a>}
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Catalog />);
