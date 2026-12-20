import React, { useState } from "react";
import { Plus, CalendarDays, Pencil } from "lucide-react";
import { useAdmin } from "./context";
import { moscowDate, phase, title, displayDate } from "../catalog/model";
import { Icon, Modal, Notice, Field, Offer, useTask } from "../catalog/ui";
import Photos from "./Photos";

function OfferEdit({ initial, close }) {
  const { db, save, notify } = useAdmin();
  const [a, set] = useState(initial);
  const [scope, choose] = useState(a.products.length ? "products" : "category");
  const [uploading, upload] = useState(false);
  const { run, error, busy } = useTask();
  const locked = uploading || busy;
  const input = (k) => ({
    required: true,
    value: a[k],
    onChange: (e) => set({ ...a, [k]: e.target.value }),
  });
  function submit(e) {
    e.preventDefault();
    run(async () => {
      await save({
        action: "save",
        kind: "offers",
        entry: {
          ...a,
          category: scope === "category" ? a.category : "",
          products: scope === "products" ? a.products : [],
        },
      });
      close();
      notify({ text: "Акция сохранена · " + phase(a) });
    });
  }
  function quit() {
    if (
      JSON.stringify(a) === JSON.stringify(initial) ||
      confirm("Закрыть без сохранения акции?")
    )
      close();
  }
  return (
    <Modal
      heading={a.id ? "Изменить акцию" : "Новая акция"}
      variant="drawer"
      close={quit}
      locked={locked}
    >
      <form className="stack" onSubmit={submit}>
        <Field label="Заголовок">
          <input data-first {...input("name")} maxLength={160} />
        </Field>
        <Field label="Условия">
          <textarea {...input("terms")} maxLength={5000} rows="3" />
        </Field>
        <div className="two">
          <Field label="Начало">
            <input type="date" {...input("start")} />
          </Field>
          <Field label="Последний день">
            <input type="date" {...input("end")} min={a.start} />
          </Field>
        </div>
        <small>
          Даты по Москве, последний день включительно. Цена товара не изменится.
        </small>
        <Field label="Где показать">
          <select value={scope} onChange={(e) => choose(e.target.value)}>
            <option value="category">В категории</option>
            <option value="products">У отдельных товаров</option>
          </select>
        </Field>
        {scope === "category" ? (
          <Field label="Категория">
            <select {...input("category")}>
              <option value="">Выберите</option>
              {db.categories.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <div className="pickList">
            {db.products.map((p) => (
              <label key={p.id} className="line">
                <input
                  type="checkbox"
                  checked={a.products.includes(p.id)}
                  onChange={(e) =>
                    set({
                      ...a,
                      products: e.target.checked
                        ? [...a.products, p.id]
                        : a.products.filter((id) => id !== p.id),
                    })
                  }
                />
                {title(p)} · {p.sku}
              </label>
            ))}
          </div>
        )}
        <h3>Фото · необязательно</h3>
        <Photos
          single
          files={a.photo ? [a.photo] : []}
          cover={a.photo}
          busy={uploading}
          setBusy={upload}
          update={(files) =>
            set((prev) => ({ ...prev, photo: files[0] || "" }))
          }
        />
        <label className="line">
          <input
            type="checkbox"
            checked={a.enabled}
            onChange={(e) => set({ ...a, enabled: e.target.checked })}
          />
          Показывать в указанные дни
        </label>
        <h3>Предпросмотр · {phase(a)}</h3>
        <Offer a={a} preview />
        <div className="stickyFoot stack">
          <Notice error={error} />
          <div className="between">
            <button type="button" onClick={quit} disabled={locked}>
              Отмена
            </button>
            <button className="primary" disabled={locked}>
              {busy ? "Сохраняем…" : "Сохранить акцию"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
export default function Offers() {
  const { db, save, notify, load } = useAdmin();
  const [edit, show] = useState(null);
  const { run, error, busy, setError } = useTask();
  function toggle(a) {
    run(async () => {
      const entry = { ...a, enabled: !a.enabled };
      await save({ kind: "offers", action: "save", entry });
      notify({ text: entry.name + " · " + phase(entry) });
    });
  }
  return (
    <main className="wrap">
      <div className="pageTitle between">
        <h1>Акции</h1>
        <button
          className="primary"
          onClick={() =>
            show({
              name: "",
              terms: "",
              category: "",
              products: [],
              photo: "",
              start: moscowDate(),
              end: moscowDate(),
              enabled: false,
            })
          }
        >
          <Plus />
          Добавить акцию
        </button>
      </div>
      <Notice
        error={error}
        retry={
          error?.status === 409
            ? () => {
                setError(null);
                load();
              }
            : null
        }
      />
      <div className="panel rows">
        {!db.offers.length && (
          <p>
            Пока нет акций. Укажите условия, сроки и товары для первого
            предложения.
          </p>
        )}
        {db.offers.map((a) => (
          <div key={a.id} className="entry line">
            <div className="grow">
              <button className="strong" onClick={() => show(a)}>
                {a.name}
              </button>
              <small>
                {displayDate(a.start)} — {displayDate(a.end)} · Москва
              </small>
            </div>
            <span className="line small">
              <CalendarDays />
              {phase(a)}
            </span>
            <div className="line">
              <button disabled={busy} onClick={() => toggle(a)}>
                {a.enabled ? "Снять с показа" : "Включить"}
              </button>
              <Icon
                label={"Изменить " + a.name}
                icon={Pencil}
                onClick={() => show(a)}
              />
            </div>
          </div>
        ))}
      </div>
      {edit && <OfferEdit initial={edit} close={() => show(null)} />}
    </main>
  );
}
