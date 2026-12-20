import React, { useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { ArrowUpRight, ArrowRight, ArrowLeft, Phone } from "lucide-react";
import { Contact } from "./ui";
import { byId, moscowDate, phase } from "./model";
import { discuss, phone, tel, whatsapp } from "./contact";
import { Factory, Partners, Selection } from "./selection";
import { Detail, List } from "./list";
import "@fontsource-variable/inter/index.css";
import "../style.css";
import "../paths.css";
import "./public.css";
import savedReviews from "./reviews.json";

const home = !!document.querySelector("#home");
const factoryId =
  location.pathname.split("/")[1] === "fabriki" &&
  location.pathname.split("/")[2];
const guide = location.pathname.startsWith("/podhod/");

const portal = (id, node) => createPortal(node, document.getElementById(id));
const initialTitle = document.title;
const description = document.querySelector("meta[name=description]");
const initialDescription = description.content;
function useCatalog() {
  const [state, set] = useState({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current;
    async function load() {
      current?.abort();
      const controller = (current = new AbortController());
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch("/api/catalog", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const db = await response.json();
        if (
          !["products", "categories", "factories", "offers"].every((key) =>
            Array.isArray(db[key]),
          )
        )
          throw Error();
        const today = moscowDate();
        db.offers = db.offers.filter((a) => phase(a, today) === "Действует");
        if (current === controller) set({ db });
      } catch {
        if (current === controller) set({ error: true });
      } finally {
        clearTimeout(timer);
      }
    }
    function refresh() {
      if (!document.hidden) load();
    }
    function restore(e) {
      if (e.persisted) refresh();
    }
    load();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", restore);
    const timer = setInterval(refresh, 30000);
    return () => {
      current?.abort();
      current = null;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", restore);
    };
  }, [attempt]);
  return {
    ...state,
    retry: () => {
      set({});
      retry((n) => n + 1);
    },
  };
}
function useHeaderPosition() {
  const [position, setPosition] = useState("top");
  useLayoutEffect(() => {
    let pivot = 0;
    let hidden = false;
    function update() {
      const root = document.documentElement;
      const bottom = root.scrollHeight - root.clientHeight;
      const y = Math.max(0, Math.min(scrollY, bottom));
      // Measure from the last turn so slow scrolling counts and small jolts don't.
      if (y === 0 || pivot - y >= 10) {
        hidden = false;
        pivot = y;
      } else if (y - pivot >= 24) {
        hidden = true;
        pivot = y;
      } else {
        pivot = hidden ? Math.max(pivot, y) : Math.min(pivot, y);
      }
      setPosition(hidden ? "hidden" : y < 24 ? "top" : "visible");
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return position;
}
function Header({ db }) {
  const position = useHeaderPosition();
  const [open, toggle] = useState(false);
  const hasPartners = db?.factories.length;
  useEffect(() => {
    function close(e) {
      if (e.key === "Escape") {
        if (open) document.querySelector("#burger").focus();
        toggle(false);
      } else if (e.type === "click" && !e.target.closest("#burger"))
        toggle(false);
    }
    document.addEventListener("keydown", close);
    document.addEventListener("click", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("click", close);
    };
  }, [open]);
  return (
    <header
      data-position={position}
      className={open ? "open" : ""}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          toggle(false);
      }}
    >
      <a className="brand" href="/">
        <img src="/mark.svg" alt="" width="34" height="34" />
        Выбор мебели
      </a>
      <a className="quickCatalog" href="/catalog/">
        Каталог
      </a>
      <button
        id="burger"
        aria-controls="menu"
        aria-label="Меню"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <span />
        <span />
      </button>
      <nav id="menu">
        <a href="/catalog/">Каталог</a>
        <a href="/#projects">Проекты</a>
        <a href="/#services">Услуги</a>
        {hasPartners > 0 && <a href="/#partners">Фабрики</a>}
        <a href="/#about">О компании</a>
        <a href="/#contact">Контакты</a>
      </nav>
      <a className="tel" href={tel} aria-label={"Позвонить " + phone}>
        <Phone />
        <span>{phone}</span>
      </a>
    </header>
  );
}
function Contacts() {
  return (
    <div className="buttons">
      <a
        className="pill white"
        href={whatsapp("Здравствуйте! Хочу подобрать мебель.")}
        target="_blank"
        rel="noopener noreferrer"
      >
        Написать в WhatsApp <ArrowUpRight />
      </a>
      <a href={tel} className="pill glass">
        <Phone />
        {phone}
      </a>
    </div>
  );
}
function Footer() {
  return (
    <footer>
      <a className="brand" href="/">
        <img width="34" height="34" src="/mark.svg" alt="" />
        Выбор мебели
      </a>
      <a href="/catalog/">Каталог</a>
      <a href="/podhod/">Услуги</a>
      <a href="/#reviews">Отзывы</a>
      <a href={tel}>{phone}</a>
      <a href="#">Наверх ↑</a>
    </footer>
  );
}
function Status({ error, retry }) {
  return (
    <section className="empty" role="status">
      {error ? (
        <>
          <h2>Каталог временно недоступен</h2>
          <p>
            Можно повторить загрузку или обсудить подбор по фото и размерам.
          </p>
          <div className="buttons">
            <button className="pill dark" onClick={retry}>
              Повторить
            </button>
            <button className="more" onClick={() => discuss({})}>
              Подобрать мебель
            </button>
          </div>
        </>
      ) : (
        "Загружаем каталог…"
      )}
    </section>
  );
}
function Reviews() {
  const [data, setData] = useState(savedReviews);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/reviews", {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const fresh = await response.json();
        if (
          typeof fresh?.rating === "string" &&
          (!fresh.count || typeof fresh.count === "string") &&
          Array.isArray(fresh.reviews) &&
          fresh.reviews.length &&
          fresh.reviews.every(
            (item) =>
              typeof item?.name === "string" &&
              item.name.trim() &&
              typeof item.text === "string" &&
              item.text.trim() &&
              (!item.date || typeof item.date === "string") &&
              Number.isInteger(item.stars) &&
              item.stars >= 0 &&
              item.stars <= 5,
          )
        )
          setData(fresh);
      } catch {
        // Keep the bundled reviews when the API is unavailable or returns HTML.
      }
    }
    refresh();
    return () => controller.abort();
  }, []);
  const { rating, count, reviews } = data;
  const current = Math.min(index, reviews.length - 1);
  const review = reviews[current];
  return (
    <>
      {portal(
        "review-rating",
        <div className="rating-summary">
          <strong>
            <span aria-hidden="true">★</span> {rating}
          </strong>
          <div>
            Яндекс Карты<small>{count}</small>
          </div>
        </div>,
      )}
      {review &&
        portal(
          "review-list",
          <article className="review-card">
            {reviews.length > 1 && (
              <div className="arrows">
                <small>
                  {current + 1} из {reviews.length}
                </small>
                <button
                  className="circle"
                  aria-label="Предыдущий отзыв"
                  disabled={!current}
                  onClick={() => setIndex(current - 1)}
                >
                  <ArrowLeft />
                </button>
                <button
                  className="circle"
                  aria-label="Следующий отзыв"
                  disabled={current === reviews.length - 1}
                  onClick={() => setIndex(current + 1)}
                >
                  <ArrowRight />
                </button>
              </div>
            )}
            <div aria-live="polite" aria-atomic="true">
              <strong>{review.name}</strong>
              <small>{review.date}</small>
              {review.stars > 0 && (
                <span aria-label={review.stars + " из 5"} role="img">
                  {"★".repeat(review.stars)}
                </span>
              )}
              <p>{review.text}</p>
            </div>
          </article>,
        )}
    </>
  );
}
function Home({ db, error, retry }) {
  const empty = error || db?.products.length === 0;
  useLayoutEffect(() => {
    document.querySelector(".cost").hidden = !db?.demo;
    document.querySelector("#calc form").dispatchEvent(new Event("input"));
    if (!db && !error) return;
    const target =
      location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ behavior: "instant" });
  }, [!!db, db?.demo, error]);
  return (
    <>
      {portal("mast", <Header db={db} />)}
      <Reviews />
      {portal(
        "start",
        empty ? (
          <button className="pill dark" onClick={() => discuss({})}>
            Подобрать мебель <ArrowUpRight />
          </button>
        ) : (
          <>
            <a className="pill dark" href="/catalog/">
              Смотреть каталог <ArrowRight />
            </a>
            <button className="pill glass" onClick={() => discuss({})}>
              Обсудить проект
            </button>
          </>
        ),
      )}
      {portal(
        "selection",
        db ? (
          db.products.length > 0 && <Selection db={db} />
        ) : (
          <Status error={error} retry={retry} />
        ),
      )}
      {portal("partners", <Partners db={db} />)}
      {portal("contacts", <Contacts />)}
      <Footer />
    </>
  );
}
function Guide() {
  return (
    <>
      <div className="partnerIntro">
        <div>
          <small>Услуги · Москва</small>
          <h1>Как мы подбираем мебель</h1>
          <p>
            Начнём с плана квартиры или фотографии комнаты. Расскажите, что
            хотите оставить и сколько готовы потратить.
          </p>
          <button className="pill dark" onClick={() => discuss({})}>
            Обсудить проект <ArrowUpRight />
          </button>
        </div>
        <figure>
          <img
            src="/interiors/materials.webp"
            width="1254"
            height="1254"
            alt="Образцы дуба, мрамора и латуни рядом с планом кухни"
          />
          <figcaption>Подбор отделки · Визуализация</figcaption>
        </figure>
      </div>
      <div className="steps">
        <section>
          <h2>Подбор и дизайн-проект</h2>
          <p>
            Если за столом по выходным собирается вся семья, проверим, хватит ли
            места для стульев и прохода к кухне. Предложим готовые модели или
            поможем с дизайн-проектом мебели на заказ. Сопоставим образцы
            отделки с полом и стенами.
          </p>
        </section>
        <section>
          <h2>Замер и расчёт</h2>
          <p>
            Организуем замер. Сверим размеры, расположение розеток и открывание
            дверей. Согласуем материалы, наполнение и фурнитуру. Покажем, что
            входит в стоимость, и отдельно обсудим доставку и сборку.
          </p>
        </section>
        <section>
          <h2>Изготовление и сборка</h2>
          <p>
            Для индивидуального заказа зафиксируем комплектацию, цену и сроки в
            договоре. Передадим проект на фабрику. Когда мебель будет готова,
            согласуем детали доставки и организуем сборку.
          </p>
        </section>
        <a className="more" href="/#projects">
          Готовые проекты <ArrowRight />
        </a>
      </div>
    </>
  );
}
function App() {
  const params = new URLSearchParams(location.search);
  const detail = params.has("model");
  const state = useCatalog();
  const { db } = state;
  const [topic, set] = useState(null);
  const factory = db && byId(db.factories, topic?.factory);
  useEffect(() => {
    const open = (e) => set(e.detail);
    document.addEventListener("discuss", open);
    return () => document.removeEventListener("discuss", open);
  }, []);
  useEffect(() => {
    if (topic?.factory && !factory) set(null);
    if (home || guide) return;
    const item =
      db &&
      (factoryId
        ? byId(db.factories, factoryId)
        : byId(db.products, params.get("model")));
    document.title = item
      ? item.name + " · Выбор мебели"
      : db && (detail || factoryId)
        ? "Страница недоступна · Выбор мебели"
        : initialTitle;
    description.content = item
      ? item.description ||
        "Подбор мебели фабрики " +
          item.name +
          " в Москве. Модели и комплектации."
      : initialDescription;
  }, [db, topic]);
  return (
    <>
      {home ? (
        <Home {...state} />
      ) : (
        <>
          <Header db={db} />
          <main className="shop">
            {guide ? (
              <Guide />
            ) : !db ? (
              <>
                <h1>{factoryId ? "Мебель фабрики" : "Каталог мебели"}</h1>
                <Status {...state} />
              </>
            ) : factoryId ? (
              <Factory db={db} id={factoryId} />
            ) : detail ? (
              <Detail db={db} params={params} />
            ) : (
              <List db={db} params={params} />
            )}
          </main>
          <section className="end">
            <h2>Нужна помощь с выбором?</h2>
            <p>
              Пришлите размеры, фото комнаты или план квартиры. Если их пока
              нет, расскажите, какую мебель ищете.
            </p>
            <Contacts />
          </section>
          <Footer />
        </>
      )}
      {topic && (!topic.factory || factory) && (
        <Contact
          {...(factory
            ? {
                local: db.demo,
                topic: "Подбор мебели",
                text:
                  "Меня интересует мебель фабрики «" +
                  factory.name +
                  "». Помогите с подбором.",
              }
            : topic)}
          close={() => set(null)}
        />
      )}
    </>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
