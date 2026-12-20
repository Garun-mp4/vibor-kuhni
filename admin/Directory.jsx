import React, { useState } from "react";
import {
  Plus,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
} from "lucide-react";
import { useAdmin, sections } from "./context";
import { templates } from "../catalog/model";
import { Icon, Modal, Notice, Field, useTask } from "../catalog/ui";

const names = { categories: "категорию", factories: "фабрику" };
export function DirectoryForm({ kind, initial, close, choose }) {
  const { save, db, notify } = useAdmin();
  const [entry, set] = useState(
    initial || { name: "", visible: true, template: "other" },
  );
  const { run, error, busy } = useTask();
  const category = kind === "categories";
  const linked = initial
    ? db.products.filter(
        (p) => p[category ? "category" : "factory"] === entry.id,
      )
    : [];
  function submit(e) {
    e.preventDefault();
    run(async () => {
      const result = await save({ action: "save", kind, entry });
      choose?.(result.id);
      close();
      notify({ text: "Сохранено · " + entry.name });
    });
  }
  return (
    <Modal
      heading={(initial ? "Изменить " : "Добавить ") + names[kind]}
      close={close}
      locked={busy}
    >
      <form className="stack" onSubmit={submit}>
        <Field label="Название">
          <input
            data-first
            value={entry.name}
            onChange={(e) => set({ ...entry, name: e.target.value })}
            required
            maxLength={80}
          />
        </Field>
        {category && (
          <Field
            label="Шаблон характеристик"
            hint={
              linked.length ? "Пока есть товары, шаблон изменить нельзя." : ""
            }
          >
            <select
              value={entry.template}
              disabled={!!linked.length}
              onChange={(e) => set({ ...entry, template: e.target.value })}
            >
              {Object.entries(templates).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
        )}
        <label className="line">
          <input
            type="checkbox"
            checked={entry.visible}
            onChange={(e) => set({ ...entry, visible: e.target.checked })}
          />
          Показывать на витрине
        </label>
        {!entry.visible && (
          <small>
            Покупатели не увидят раздел и его товары. Связано моделей —{" "}
            {linked.length}. При включении опубликованные модели появятся снова,
            если второй раздел тоже виден.
          </small>
        )}
        <Notice error={error} />
        <div className="between">
          <button type="button" disabled={busy} onClick={close}>
            Отмена
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Сохраняем…" : "Сохранить"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export default function Directory({ kind }) {
  const { db, save, notify, load } = useAdmin();
  const { run, error, busy, setError } = useTask();
  const [edit, show] = useState(null),
    [remove, ask] = useState(null);
  const list = db[kind],
    category = kind === "categories";
  function change(action, entry) {
    run(async () => {
      await save({
        action,
        kind,
        entry,
        order: JSON.stringify(list.map((x) => x.id)),
      });
      ask(null);
      notify({
        text:
          action === "delete" ? "Удалено · " + entry.name : "Порядок сохранён",
      });
    });
  }
  const close = () => {
    ask(null);
    setError(null);
  };
  return (
    <main className="wrap">
      <div className="pageTitle between">
        <h1>{sections[kind]}</h1>
        <button className="primary" onClick={() => show({})}>
          <Plus />
          Добавить <span className="desktop">{names[kind]}</span>
        </button>
      </div>
      {!remove && (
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
      )}
      <div className="panel rows">
        {!list.length && (
          <p>Добавьте {names[kind]}, чтобы выбирать её при создании товара.</p>
        )}
        {list.map((x, i) => {
          const linked = db.products.filter(
            (p) => p[category ? "category" : "factory"] === x.id,
          );
          return (
            <div key={x.id} className="entry line">
              <div className="grow">
                <button className="strong" onClick={() => show(x)}>
                  {x.name}
                </button>
                <small>
                  {category ? templates[x.template] + " · " : ""}Товаров —{" "}
                  {linked.length}
                </small>
              </div>
              <div className="line small">
                {x.visible ? <Eye /> : <EyeOff />}
                {x.visible ? "На сайте" : "Скрыто"}
              </div>
              <div className="line">
                {[-1, 1].map((step) => (
                  <Icon
                    key={step}
                    icon={step < 0 ? ChevronUp : ChevronDown}
                    label={(step < 0 ? "Выше · " : "Ниже · ") + x.name}
                    disabled={busy || !list[i + step]}
                    onClick={() => change("move", { ...x, step })}
                  />
                ))}
                <Icon
                  icon={Pencil}
                  label={"Изменить " + x.name}
                  onClick={() => show(x)}
                />
                <Icon
                  icon={Trash2}
                  label={"Удалить " + x.name}
                  onClick={() => ask(x)}
                />
              </div>
            </div>
          );
        })}
      </div>
      {edit && (
        <DirectoryForm
          kind={kind}
          initial={edit.id ? edit : null}
          close={() => show(null)}
        />
      )}
      {remove && (
        <Modal
          heading={"Удалить «" + remove.name + "»?"}
          close={close}
          locked={busy}
        >
          <p>
            Удалить можно только пустой раздел без связанных товаров и акций.
            Это действие нельзя отменить.
          </p>
          <Notice error={error} />
          <div className="between">
            <button data-first disabled={busy} onClick={close}>
              Отмена
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => change("delete", remove)}
            >
              Удалить
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
