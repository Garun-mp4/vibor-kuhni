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
  ChevronLeft,
  ChevronRight,
  Maximize2,
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
} from "lucide-react";
import { title, byId, info, price, phase, applies, displayDate } from "./model";
import { phone, tel, whatsapp, factoryUrl } from "./contact";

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
      title={Object.hasOwn(options, value) ? options[value] : undefined}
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
      {a.photo && (
        <Picture id={a.photo} preview={preview} alt={a.name} loading="lazy" />
      )}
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
export function Picture({ id, small, preview, alt, ...props }) {
  const [failed, fail] = useState(null);
  if (failed === id)
    return <span className="missing">Фото временно недоступно</span>;
  return (
    <img
      {...props}
      src={photo(id, small, preview)}
      alt={alt}
      onError={() => fail(id)}
    />
  );
}
function ProductImages({ p, preview }) {
  const [chosen, setChosen] = useState(p.cover);
  const [zoom, setZoom] = useState(false);
  const picture = p.photos.includes(chosen) ? chosen : p.cover;
  const touch = useRef(null);
  const gallery = useRef();
  function move(step) {
    const i = p.photos.indexOf(picture);
    if (p.photos.length > 1)
      setChosen(p.photos[(i + step + p.photos.length) % p.photos.length]);
  }
  const gestures = {
    onTouchStart: (e) => {
      touch.current = e.touches.length === 1 ? e.touches[0] : null;
    },
    onTouchEnd: (e) => {
      if (!touch.current) return;
      const end = e.changedTouches[0],
        dx = end.clientX - touch.current.clientX;
      if (
        Math.abs(dx) >
        Math.max(45, Math.abs(end.clientY - touch.current.clientY))
      )
        move(dx < 0 ? 1 : -1);
      touch.current = null;
    },
  };
  useEffect(() => {
    if (p.photos.length < 2 || (preview && !zoom)) return;
    const arrow = (e) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (!zoom && document.querySelector("dialog[open]"))
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        move(e.key === "ArrowRight" ? 1 : -1);
      }
    };
    document.addEventListener("keydown", arrow);
    return () => document.removeEventListener("keydown", arrow);
  });
  useEffect(() => {
    const el = gallery.current?.querySelector("[aria-pressed=true]");
    if (el && el.parentElement.scrollWidth > el.parentElement.clientWidth)
      el.parentElement.scrollLeft =
        el.offsetLeft - el.parentElement.clientWidth / 2 + el.clientWidth / 2;
  }, [picture]);
  return (
    <>
      <div className="productImages" ref={gallery}>
        {picture ? (
          <button
            type="button"
            className="heroPhoto"
            {...gestures}
            onClick={() => setZoom(true)}
            aria-label="Увеличить фото"
          >
            <Picture id={picture} preview={preview} alt={title(p)} />
            {!preview && <Maximize2 />}
          </button>
        ) : (
          <div className="placeholder">
            <ImageIcon />
            Здесь будет обложка
          </div>
        )}

        {p.photos.length > 1 && (
          <div className="film">
            {p.photos.map((f, i) => (
              <button
                key={f}
                type="button"
                aria-label={"Ракурс " + (i + 1)}
                aria-pressed={picture === f}
                onClick={() => setChosen(f)}
              >
                <Picture id={f} small preview={preview} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>
      {zoom && (
        <Modal heading={title(p)} close={() => setZoom(false)} variant="zoom">
          <div className="enlarged" {...gestures}>
            <Picture id={picture} preview={preview} alt={title(p)} />
            {p.photos.length > 1 && (
              <div className="line">
                <Icon
                  label="Предыдущее фото"
                  icon={ChevronLeft}
                  onClick={() => move(-1)}
                />
                {p.photos.indexOf(picture) + 1} / {p.photos.length}
                <Icon
                  label="Следующее фото"
                  icon={ChevronRight}
                  onClick={() => move(1)}
                />
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
export function Card({ db, p, preview = false }) {
  const [contact, setContact] = useState(false);
  const Title = preview ? "h2" : "h1";
  const keys = info(db, p);
  const base =
    keys.includes("Состав предложения") && p.specs["Состав предложения"];
  const contents = [...new Set([base, p.contents].filter(Boolean))].join("\n");
  const composition = contents && (
    <div className="composition">
      <h3>{p.mode === "from" ? "Базовая комплектация" : "Комплектация"}</h3>
      <p>{contents}</p>
    </div>
  );
  const pairs = [
    ...keys
      .filter((k) => k !== "Состав предложения")
      .map((k) => [k, p.specs[k]]),
    ...p.extras,
  ].filter(([k, v]) => k && v);
  const request = p.custom ? "Обсудить проект" : "Уточнить модель";
  const factory = byId(db.factories, p.factory)?.name;
  return (
    <article className="productCard panel">
      <ProductImages p={p} preview={preview} key={p.cover} />
      <div className="cardBody stack">
        <div>
          <small>
            {preview ? factory : <a href={factoryUrl(p.factory)}>{factory}</a>}
            {p.sku && " · Арт. " + p.sku}
          </small>
          <Title className={title(p).length > 45 ? "longTitle" : undefined}>
            {title(p)}
          </Title>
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
        {contents.length <= 180 && composition}
        <button
          type="button"
          className={preview ? "secondary" : "pill dark"}
          onClick={() => setContact(true)}
        >
          {request}
        </button>
        {contents.length > 180 && composition}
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
        {db.offers
          .filter((a) => phase(a) === "Действует" && applies(a, p))
          .map((a) => (
            <Offer key={a.id} a={a} preview={preview} />
          ))}
      </div>
      {contact && (
        <Contact
          topic={request}
          local={preview || db.demo}
          text={[
            p.custom
              ? "Хочу обсудить проект по моим размерам."
              : "Подскажите, пожалуйста, варианты исполнения и условия заказа.",
            [
              title(p),
              factory,
              p.sku ? "Арт. " + p.sku : "Код " + (p.id || "не присвоен"),
              price(p) +
                (p.amount && p.mode !== "request" ? " / " + p.unit : ""),
            ]
              .filter(Boolean)
              .join(" · "),
            contents.length > 240
              ? [...contents].slice(0, 237).join("") + "…"
              : contents,
          ]
            .filter(Boolean)
            .join("\n")}
          hint="Уточним состав, стоимость доставки и сборки для вашего адреса."
          close={() => setContact(false)}
        />
      )}
    </article>
  );
}

export function Contact({
  topic = "Обсудить проект",
  text = "Хочу обсудить подбор мебели.",
  hint = "Расскажите о комнате и бюджете. План, фото или размеры можно приложить в WhatsApp.",
  local = false,
  close,
}) {
  const message = "Здравствуйте! " + text;
  const [copied, set] = useState("");
  const ref = useRef();
  useEffect(() => set(""), [message]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      set("Текст скопирован");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(ref.current);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      set("Скопируйте выделенный текст");
    }
  }
  return (
    <Modal heading={topic} close={close} variant="inquiry">
      <p ref={ref} className="message">
        {message}
      </p>
      <small>
        {local ? "Только локальный просмотр. Отправка отключена." : hint}
      </small>
      <button
        type="button"
        className={local ? "primary pill dark" : "secondary pill"}
        onClick={copy}
      >
        Скопировать текст
      </button>
      <span role="status">{copied}</span>
      {!local && (
        <>
          <a
            className="pill dark"
            target="_blank"
            rel="noopener noreferrer"
            href={whatsapp(message)}
          >
            Открыть WhatsApp <ArrowUpRight />
          </a>
          <a className="pill" href={tel}>
            Позвонить {phone}
          </a>
        </>
      )}
    </Modal>
  );
}
