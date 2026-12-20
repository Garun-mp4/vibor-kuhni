import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useId,
} from "react";
import {
  X,
  Search,
  Image as ImageIcon,
  ChevronDown,
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
} from "lucide-react";
import { title, byId, info, price, phase, applies, displayDate } from "./model";
import "./ui.css";

export async function api(route, data) {
  let response, result;
  try {
    response = await fetch(
      "/api/" + route,
      data === undefined
        ? { cache: "no-store" }
        : {
            method: "POST",
            headers: { "X-Catalog": "local" },
            body: data instanceof File ? data : JSON.stringify(data),
          },
    );
    result = await response.json();
  } catch {
    throw new Error(
      "Нет связи с каталогом. Проверьте запуск сервера и повторите.",
    );
  }
  if (!response.ok)
    throw Object.assign(new Error(result.error), {
      status: response.status,
      field: result.field,
    });
  return result;
}
export function useTask() {
  const [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run(fn) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, error, busy, setError };
}
export const photo = (id, small = false, privateMode = false) =>
  "/api/photo/" +
  id +
  "?" +
  (small ? "small&" : "") +
  (privateMode ? "private" : "");
export const productUrl = (p) => "/catalog/?model=" + encodeURIComponent(p.id);
export function Brand() {
  return (
    <a className="brand" href="/" target="_blank" rel="noopener">
      <img src="/mark.svg" width="30" height="30" alt="" />
      Выбор мебели
    </a>
  );
}
export function Visit({ p }) {
  return (
    <a
      className="line"
      href={p ? productUrl(p) : "/catalog/"}
      target="_blank"
      rel="noopener"
    >
      {p ? "На витрине" : "Витрина"}
      <ArrowUpRight />
    </a>
  );
}
export function Icon({ icon: Symbol, label, ...props }) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={label}
      title={label}
      {...props}
    >
      <Symbol />
    </button>
  );
}
export function Notice({ error, retry }) {
  if (!error) return null;
  return (
    <div role="alert" className="error">
      <AlertCircle />
      <span>
        {error.message || error}{" "}
        {error.status === 401 && (
          <a href="/admin/" target="_blank" rel="noopener">
            Войти в новой вкладке
          </a>
        )}
        {retry && (
          <button type="button" onClick={retry}>
            Повторить
          </button>
        )}
      </span>
    </div>
  );
}
export function Modal({
  heading,
  close,
  children,
  variant = "",
  locked = false,
}) {
  const ref = useRef(),
    id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector("[data-first]")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={variant}
      aria-labelledby={id}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!locked) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !locked) {
          const bounds = ref.current.getBoundingClientRect();
          if (
            e.clientX < bounds.left ||
            e.clientX > bounds.right ||
            e.clientY < bounds.top ||
            e.clientY > bounds.bottom
          )
            close();
        }
      }}
    >
      <div className="modalInner">
        <div className="modalHead between">
          <h2 id={id}>{heading}</h2>
          <Icon icon={X} label="Закрыть" onClick={close} disabled={locked} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Field({ label, error, children, hint, wide = false }) {
  return (
    <div className={"field" + (wide ? " wide" : "")}>
      <label>
        <span>{label}</span>
        {children}
      </label>
      {hint && <small>{hint}</small>}
      <Notice error={error} />
    </div>
  );
}
export function Filter({ label, value, onChange, options, icon: Symbol }) {
  return (
    <label
      className={"filter line" + (value ? " active" : "")}
      title={options[value]}
    >
      {Symbol && <Symbol />}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(options).map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  );
}
export const choices = (rows, first) =>
  Object.fromEntries([
    ["", first],
    ...rows.map((x) => [x.id, x.name + (x.visible ? "" : " · скрыто")]),
  ]);
export function Finder({ value, onChange }) {
  return (
    <label className="finder line">
      <Search />
      <input
        type="search"
        aria-label="Поиск по названию или артикулу"
        placeholder="Название или артикул"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Offer({ a, preview }) {
  return (
    <section className="offer">
      {a.photo && <img src={photo(a.photo, false, preview)} alt="" />}
      <div className="line">
        <CalendarDays />
        <small>
          {displayDate(a.start)} — {displayDate(a.end)}
        </small>
      </div>
      <h3>{a.name || "Заголовок акции"}</h3>
      <p>{a.terms}</p>
    </section>
  );
}
export function Card({ db, p, preview = false }) {
  const [chosen, setChosen] = useState(""),
    [contact, setContact] = useState(false),
    [zoom, setZoom] = useState(false);
  useEffect(() => {
    setChosen("");
  }, [p.cover]);
  const picture = p.photos.includes(chosen) ? chosen : p.cover;
  const pairs = [
    ...info(db, p).map((k) => [k, p.specs[k]]),
    ...p.extras,
  ].filter(([k, v]) => k && v);
  const request = p.custom ? "Обсудить проект" : "Уточнить модель";
  const factory = byId(db.factories, p.factory)?.name;
  return (
    <article className="productCard panel">
      {picture ? (
        <button
          className="heroPhoto"
          onClick={() => setZoom(true)}
          aria-label="Увеличить фото"
        >
          <img src={photo(picture, false, preview)} alt={title(p)} />
        </button>
      ) : (
        <div className="placeholder">
          <ImageIcon />
          Здесь будет обложка
        </div>
      )}
      <div className="cardBody stack">
        {p.photos.length > 1 && (
          <div className="film">
            {p.photos.map((f, i) => (
              <button
                key={f}
                aria-label={"Ракурс " + (i + 1)}
                aria-pressed={picture === f}
                onClick={() => setChosen(f)}
              >
                <img alt="" src={photo(f, true, preview)} />
              </button>
            ))}
          </div>
        )}
        <div>
          <small>
            {[factory, p.sku && "Арт. " + p.sku].filter(Boolean).join(" · ")}
          </small>
          <h2>{title(p)}</h2>
        </div>
        <div className="between cardPrice">
          <small>{p.custom ? "На заказ" : "Стандартная модель"}</small>
          <div>
            <strong>
              {p.amount || p.mode === "request" ? price(p) : "Цена не указана"}
            </strong>
            {!!p.amount && p.mode !== "request" && <small> / {p.unit}</small>}
          </div>
        </div>
        {p.description && <p>{p.description}</p>}
        {!!pairs.length && (
          <dl>
            {pairs.map(([k, v], i) => (
              <div key={i}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {p.contents && (
          <div>
            <h3>Комплектация</h3>
            <p>{p.contents}</p>
          </div>
        )}
        {db.offers
          .filter((a) => phase(a) === "Действует" && applies(a, p))
          .map((a) => (
            <Offer key={a.id} a={a} preview={preview} />
          ))}
        <button
          className={preview ? "secondary" : "primary"}
          onClick={() => setContact(true)}
        >
          {request}
        </button>
      </div>
      {zoom && (
        <Modal heading={title(p)} close={() => setZoom(false)} variant="zoom">
          <img src={photo(picture, false, preview)} alt={title(p)} />
        </Modal>
      )}
      {contact && (
        <Modal heading="Пример обращения" close={() => setContact(false)}>
          <p>
            Хочу {request.toLowerCase()} — {title(p)}. {factory} · Артикул{" "}
            {p.sku || "не указан"} · {price(p)}
            {p.amount ? " / " + p.unit : ""}
          </p>
          {p.contents && <p>{p.contents}</p>}
          <small>
            Код модели {p.id || "появится после сохранения"}. Это локальный
            просмотр. Ничего не отправлено.
          </small>
        </Modal>
      )}
    </article>
  );
}
