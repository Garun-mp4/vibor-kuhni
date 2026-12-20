import React, { useLayoutEffect, useRef, useState } from "react";
import { Check, X, Pencil, ArrowRight } from "lucide-react";
import { useAdmin } from "./context";
import {
  price,
  parsePrice,
  rub,
  priceError,
  title,
  visible,
} from "../catalog/model";
import { Icon, Modal, Notice, useTask } from "../catalog/ui";

export const editable = (p) => p.mode !== "request" && p.status !== "archive";
export function Money({ p }) {
  return (
    <span className={price(p).length >= 14 ? "money large" : "money"}>
      {price(p)}
      {p.mode !== "request" && <small>за {p.unit}</small>}
    </span>
  );
}
const row = (p, amount) => ({ id: p.id, version: p.version, amount });
export function Inline({ p }) {
  const { save, notify, load } = useAdmin();
  const [draft, set] = useState(null);
  const { run, error, busy, setError } = useTask();
  const id = "price-" + p.id;
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (!draft && restoreFocus.current) {
      document.getElementById(id)?.focus({ preventScroll: true });
      restoreFocus.current = false;
    }
  }, [draft, id]);
  const cancel = () => {
    restoreFocus.current = true;
    set(null);
    setError(null);
  };
  if (!editable(p)) return <Money p={p} />;
  if (!draft)
    return (
      <button
        id={id}
        className="editPrice"
        aria-label={"Изменить цену " + title(p)}
        onClick={() => set({ original: p, raw: rub(p.amount) })}
      >
        <Pencil />
        <Money p={p} />
      </button>
    );
  const amount = parsePrice(draft.raw);
  function submit(e) {
    e.preventDefault();
    if (!amount) return setError(new Error(priceError));
    if (amount === draft.original.amount) return cancel();
    run(async () => {
      await save({ action: "prices", rows: [row(draft.original, amount)] });
      cancel();
      notify({ text: "Цена сохранена · " + price({ ...p, amount }), id: p.id });
    });
  }
  return (
    <form
      className="quick"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) cancel();
      }}
    >
      <small>
        {p.mode === "from" ? "От · " : ""}₽ за {p.unit}
      </small>
      <input
        aria-label="Новая цена"
        disabled={busy}
        autoFocus
        inputMode="decimal"
        onFocus={(e) => e.target.select()}
        value={draft.raw}
        onChange={(e) => {
          set({ ...draft, raw: e.target.value });
          if (parsePrice(e.target.value)) setError(null);
        }}
        onBlur={() => {
          if (!amount) setError(new Error(priceError));
        }}
      />
      <div className="line">
        <Icon label="Отменить цену" icon={X} onClick={cancel} disabled={busy} />
        <Icon
          type="submit"
          disabled={busy}
          label="Сохранить цену"
          icon={Check}
        />
      </div>
      <Notice error={error} />
      {error?.status === 409 && (
        <button
          type="button"
          onClick={() => {
            cancel();
            load();
          }}
        >
          Обновить
        </button>
      )}
    </form>
  );
}

export function Bulk({ items, close, done }) {
  const { db, save, notify, load } = useAdmin();
  const [raw, set] = useState(() => items.map((p) => rub(p.amount)));
  const [touched, touch] = useState({}),
    [review, show] = useState(false);
  const { run, busy, error } = useTask();
  const parsed = raw.map(parsePrice);
  const changes = items.flatMap((p, i) =>
    editable(p) && p.amount !== parsed[i] ? [row(p, parsed[i])] : [],
  );
  const live = items.filter(
    (p) => changes.some((c) => c.id === p.id) && visible(db, p),
  ).length;
  function submit(e) {
    e.preventDefault();
    const index = items.findIndex(
      (p, i) =>
        editable(p) && !parsed[i] && (p.amount !== null || raw[i].trim()),
    );
    if (index !== -1) {
      touch(items.map(() => true));
      document.getElementById("bulk-" + index).focus();
      return;
    }
    if (!review) {
      show(true);
      e.currentTarget.closest("dialog").scrollTop = 0;
      return;
    }
    run(async () => {
      await save({ action: "prices", rows: changes });
      done();
      notify({ text: "Цены сохранены · " + changes.length });
    });
  }
  return (
    <Modal
      heading={review ? "Проверить цены" : "Изменить цены"}
      variant="drawer"
      close={close}
      locked={busy}
    >
      <form onSubmit={submit}>
        <p>
          {review
            ? "Изменится цен — " +
              changes.length +
              ", на витрине — " +
              live +
              "."
            : "Выбрано товаров — " +
              items.length +
              ". Суммы в рублях. Режим и единица сохранятся."}
        </p>
        <div className="bulkRow th">
          <span>Модель</span>
          <span>Сейчас</span>
          <span>Новая цена</span>
        </div>
        {items.map((p, i) => {
          const change = changes.find((c) => c.id === p.id);
          if (review && !change) return null;
          const invalid =
            editable(p) &&
            !parsed[i] &&
            touched[i] &&
            (p.amount !== null || !!raw[i].trim());
          return (
            <div key={p.id} className={"bulkRow" + (change ? " changed" : "")}>
              <div>
                <strong>{title(p)}</strong>
                <small>
                  {[p.sku, visible(db, p) ? "На сайте" : "Не на сайте"]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <Money p={p} />
              {!editable(p) ? (
                <small>Без изменений</small>
              ) : review ? (
                <Money p={{ ...p, amount: parsed[i] }} />
              ) : (
                <label>
                  <input
                    id={"bulk-" + i}
                    aria-label={"Цена " + title(p)}
                    aria-invalid={!!invalid}
                    inputMode="decimal"
                    value={raw[i]}
                    onChange={(e) =>
                      set(raw.map((s, j) => (i === j ? e.target.value : s)))
                    }
                    onBlur={() => touch({ ...touched, [i]: true })}
                  />
                  <small>
                    {p.mode === "from" ? "От · " : ""}₽ за {p.unit}
                  </small>
                </label>
              )}
              {invalid && <Notice error={priceError} />}
            </div>
          );
        })}
        <div className="stickyFoot stack">
          <Notice error={error} />
          {error?.status === 409 && (
            <button
              type="button"
              onClick={() => {
                close();
                load();
              }}
            >
              Закрыть и обновить список
            </button>
          )}
          {!changes.length && (
            <small>Измените сумму. Для смены режима цены откройте товар.</small>
          )}
          <div className="between">
            <button
              type="button"
              onClick={() => (review ? show(false) : close())}
              disabled={busy}
            >
              {review ? "К правке" : "Отмена"}
            </button>
            <button className="primary" disabled={!changes.length || busy}>
              {busy
                ? "Сохраняем…"
                : review
                  ? "Сохранить цены (" + changes.length + ")"
                  : "Проверить (" + changes.length + ")"}
              {!review && <ArrowRight />}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
