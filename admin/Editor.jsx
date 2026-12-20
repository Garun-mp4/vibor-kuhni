import React, { useEffect, useState } from "react";
import { ArrowLeft, Plus, Eye, X, CheckCircle2 } from "lucide-react";
import { useAdmin } from "./context";
import { Status } from "./Products";
import { DirectoryForm } from "./Directory";
import Photos from "./Photos";
import {
  Card,
  Icon,
  Visit,
  Modal,
  Notice,
  Field,
  useTask,
} from "../catalog/ui";
import {
  byId,
  visible,
  info,
  errors,
  rub,
  parsePrice,
  priceError,
  modes,
  units,
  title,
} from "../catalog/model";

export default function Editor({ initial }) {
  const { db, save, dirty, back, leave, notify, load } = useAdmin();
  const [saved, remember] = useState(initial),
    [p, set] = useState(initial);
  const [raw, type] = useState(rub(p.amount)),
    [add, showAdd] = useState(null),
    [preview, show] = useState(false);
  const [uploading, upload] = useState(false),
    [touched, touch] = useState({}),
    [attempt, attempted] = useState(false);
  const { run, error, busy, setError } = useTask();
  const locked = busy || uploading;
  const current = {
    ...p,
    amount: p.mode === "request" ? null : parsePrice(raw),
  };
  const changed =
    JSON.stringify(current) !== JSON.stringify(saved) ||
    (p.mode !== "request" && !!raw.trim() && !current.amount);
  useEffect(() => {
    dirty.current = changed || locked;
    return () => {
      dirty.current = false;
    };
  }, [changed, locked]);
  const live = saved.status === "live";
  const checks = errors(db, current, true);
  if (p.extras.some(([k, v]) => !!k.trim() !== !!v.trim()))
    checks.extras = "Заполните параметр и значение либо очистите оба поля.";
  const problem = (k) =>
    error?.field === k
      ? error.message
      : attempt || touched[k]
        ? checks[k]
        : null;
  function patch(data) {
    set((prev) => ({ ...prev, ...data }));
    if (
      error?.field &&
      (Object.hasOwn(data, error.field) ||
        (error.field === "sku" && data.factory))
    )
      setError(null);
  }
  const events = (k) => ({
    id: k,
    "aria-invalid": !!problem(k),
    onBlur: () => touch((t) => ({ ...t, [k]: true })),
  });
  const input = (k) => ({
    ...events(k),
    value: p[k],
    onChange: (e) => patch({ [k]: e.target.value }),
  });
  function focus(k) {
    requestAnimationFrame(() => {
      const field = document.getElementById(k);
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: "center" });
    });
  }
  function submit(status) {
    const publish = status === "live";
    const issues = publish ? checks : errors(db, current, false);
    if (current.mode !== "request" && raw.trim() && !current.amount)
      issues.amount = priceError;
    attempted(publish);
    touch(Object.fromEntries(Object.keys(issues).map((k) => [k, true])));
    const first = [
      "name",
      "category",
      "factory",
      "sku",
      "photos",
      "amount",
      "extras",
      "description",
    ].find((k) => issues[k]);
    if (first) {
      focus(first);
      return;
    }
    run(async () => {
      try {
        const result = await save({
          action: "save",
          kind: "products",
          entry: { ...current, status },
        });
        const next = byId(result.db.products, result.id);
        remember(next);
        set(next);
        type(rub(next.amount));
        touch({});
        attempted(false);
        notify({
          text: publish
            ? visible(result.db, next)
              ? live
                ? "Карточка обновлена на сайте"
                : "Товар опубликован"
              : "Сохранено, но раздел скрыт"
            : status === "draft"
              ? "Черновик сохранён"
              : "Скрытая модель сохранена",
          id: next.id,
        });
      } catch (e) {
        if (e.field) focus(e.field);
        throw e;
      }
    });
  }
  const template = byId(db.categories, p.category)?.template;
  function directory(k, kind, label) {
    return (
      <div className="dirSelect" key={kind}>
        <Field label={label} error={problem(k)}>
          <select {...input(k)}>
            <option value="">Выберите</option>
            {db[kind].map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.visible ? "" : " · скрыто"}
              </option>
            ))}
          </select>
        </Field>
        <Icon
          icon={Plus}
          label={k === "category" ? "Добавить категорию" : "Добавить фабрику"}
          onClick={() => showAdd({ kind, k })}
        />
      </div>
    );
  }
  function extra(i, j, value) {
    patch({
      extras: p.extras.map((row, index) =>
        index === i ? row.map((s, col) => (col === j ? value : s)) : row,
      ),
    });
  }
  const missing = [
    byId(db.categories, p.category),
    byId(db.factories, p.factory),
  ].filter((x) => x && !x.visible);
  const inactive = Object.keys(p.specs).filter(
    (k) => p.specs[k] && !info(db, p).includes(k),
  );
  const unsaved = locked
    ? uploading
      ? "Загружаем фото…"
      : "Сохраняем…"
    : changed
      ? "Не сохранено"
      : saved.id
        ? "Сохранено"
        : "Новая карточка";
  return (
    <>
      <div className="editBar">
        <div className="wrap between">
          <div className="line">
            <button
              aria-label="Вернуться к товарам"
              onClick={() => {
                if (leave()) back();
              }}
              disabled={busy}
            >
              <ArrowLeft />
              Товары
            </button>
            <Status p={saved} />
          </div>
          <div className="line progress" role="status">
            {!locked && !changed && saved.id && <CheckCircle2 />}
            {unsaved}
          </div>
          <div className="actions line">
            <button
              className="mobile"
              onClick={() => show(true)}
              aria-label="Предпросмотр"
            >
              <Eye />
              <span>Просмотр</span>
            </button>
            {!live && (
              <button
                aria-label={
                  p.status === "draft" ? "Сохранить черновик" : "Сохранить"
                }
                disabled={locked}
                onClick={() => submit(p.status)}
              >
                {p.status === "draft" ? (
                  <>
                    <span className="desktop">Сохранить черновик</span>
                    <span className="mobile">В черновик</span>
                  </>
                ) : (
                  "Сохранить"
                )}
              </button>
            )}
            <button
              className="primary"
              disabled={locked}
              onClick={() => submit("live")}
            >
              {live ? "Обновить на сайте" : "Опубликовать"}
            </button>
          </div>
        </div>
      </div>
      <main className="wrap editor">
        <div className="pageTitle between">
          <h1 id="editorTitle" tabIndex="-1">
            {saved.id ? title(saved) : "Новый товар"}
          </h1>
          {visible(db, saved) && <Visit p={saved} />}
        </div>
        <div className="editorGrid">
          <fieldset className="formStack" disabled={busy}>
            <section className="panel stack">
              <h2>О товаре</h2>
              <Field label="Название" error={problem("name")}>
                <input
                  {...input("name")}
                  maxLength={160}
                  placeholder="Например, кровать «Лира»"
                />
              </Field>
              <div className="two">
                {directory("category", "categories", "Категория")}
                {directory("factory", "factories", "Фабрика")}
                <Field label="Артикул · необязательно" error={problem("sku")}>
                  <input
                    {...input("sku")}
                    maxLength={160}
                    placeholder="LR-160"
                  />
                </Field>
                <Field label="Исполнение">
                  <select
                    value={p.custom ? "custom" : "standard"}
                    onChange={(e) =>
                      patch({ custom: e.target.value === "custom" })
                    }
                  >
                    <option value="standard">Стандартная модель</option>
                    <option value="custom">На заказ</option>
                  </select>
                </Field>
              </div>
              {!!missing.length && (
                <small>
                  Скрыто — {missing.map((x) => x.name).join(", ")}. Товар не
                  будет виден до включения раздела.
                </small>
              )}
            </section>
            <section className="panel stack">
              <div className="between">
                <h2>Фотографии</h2>
                <small>{p.photos.length} из 12</small>
              </div>
              <Photos
                files={p.photos}
                cover={p.cover}
                update={(photos, cover) => patch({ photos, cover })}
                busy={uploading}
                setBusy={upload}
                error={problem("photos")}
              />
            </section>
            <section className="panel stack">
              <h2>Цена</h2>
              <div className="segments" role="group" aria-label="Режим цены">
                {Object.entries(modes).map(([v, n]) => (
                  <button
                    type="button"
                    aria-pressed={p.mode === v}
                    key={v}
                    onClick={() => patch({ mode: v })}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {p.mode !== "request" ? (
                <div className="two">
                  <Field label="Сумма, ₽" error={problem("amount")}>
                    <input
                      {...events("amount")}
                      value={raw}
                      inputMode="decimal"
                      placeholder="48 900"
                      onChange={(e) => {
                        type(e.target.value);
                        if (error?.field === "amount") setError(null);
                      }}
                      onBlur={() => {
                        touch({ ...touched, amount: true });
                        if (current.amount) type(rub(current.amount));
                      }}
                    />
                  </Field>
                  <Field label="За единицу">
                    <select {...input("unit")}>
                      {units.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : (
                <small>Покупатель увидит «По запросу» без суммы.</small>
              )}
            </section>
            <section className="panel stack">
              <h2>Характеристики</h2>
              {template === "table" && (
                <label className="line">
                  <input
                    type="checkbox"
                    checked={p.extendable}
                    onChange={(e) => patch({ extendable: e.target.checked })}
                  />
                  Раздвижной стол
                </label>
              )}
              {!!inactive.length && (
                <small>
                  Сохранены в карточке, но скрыты для этого шаблона —{" "}
                  {inactive.join(", ")}. Верните прежний выбор, чтобы их
                  изменить.
                </small>
              )}
              <div className="two">
                {info(db, p).map((k) => (
                  <Field key={k} label={k}>
                    <input
                      maxLength={500}
                      value={p.specs[k] || ""}
                      onChange={(e) =>
                        patch({ specs: { ...p.specs, [k]: e.target.value } })
                      }
                    />
                  </Field>
                ))}
              </div>
              {p.extras.map((row, i) => (
                <div className="extra" key={i}>
                  {row.map((s, j) => (
                    <Field key={j} label={j ? "Значение" : "Параметр"}>
                      <input
                        id={!i && !j ? "extras" : undefined}
                        value={s}
                        maxLength={500}
                        onChange={(e) => extra(i, j, e.target.value)}
                      />
                    </Field>
                  ))}
                  <Icon
                    icon={X}
                    label="Убрать параметр"
                    onClick={() =>
                      patch({ extras: p.extras.filter((_, idx) => idx !== i) })
                    }
                  />
                </div>
              ))}
              <Notice error={problem("extras")} />
              <button
                className="start"
                disabled={p.extras.length >= 40}
                onClick={() => patch({ extras: [...p.extras, ["", ""]] })}
              >
                <Plus />
                Добавить параметр
              </button>
            </section>
            <section className="panel stack">
              <h2>Описание и комплектация</h2>
              <Field label="Описание" error={problem("description")}>
                <textarea
                  {...input("description")}
                  maxLength={5000}
                  rows="5"
                  placeholder="Материалы, особенности модели и для кого она подойдёт"
                />
              </Field>
              <Field label="Особенности комплектации">
                <textarea
                  {...input("contents")}
                  maxLength={5000}
                  rows="3"
                  placeholder="Что входит в цену, что можно добавить отдельно"
                />
              </Field>
            </section>
          </fieldset>
          <aside className="desktop stack">
            <div className="between">
              <h2>Предпросмотр</h2>
              <small>Виден только вам</small>
            </div>
            <Card db={db} p={current} preview />
          </aside>
        </div>
      </main>
      {error && !error.field && (
        <div className="toast">
          <Notice error={error} />
          {error.status === 409 && (
            <button
              onClick={() => {
                if (leave()) {
                  back();
                  load();
                }
              }}
            >
              Закрыть и обновить
            </button>
          )}
          <Icon
            icon={X}
            label="Закрыть ошибку"
            onClick={() => setError(null)}
          />
        </div>
      )}
      {preview && (
        <Modal
          heading="Предпросмотр"
          variant="preview"
          close={() => show(false)}
        >
          <small>Виден только вам</small>
          <Card db={db} p={current} preview />
        </Modal>
      )}
      {add && (
        <DirectoryForm
          kind={add.kind}
          close={() => showAdd(null)}
          choose={(id) => patch({ [add.k]: id })}
        />
      )}
    </>
  );
}
