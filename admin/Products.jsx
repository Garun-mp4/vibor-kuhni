import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FilePenLine,
  EyeOff,
  Archive,
  Ellipsis,
  SlidersHorizontal,
  ArrowDownUp,
  Plus,
  Image as ImageIcon,
  Copy,
  Trash2,
  Undo2,
  Eye,
  Pencil,
  X,
  ExternalLink,
} from "lucide-react";
import { useAdmin } from "./context";
import { visible, normalized, statuses, title, byId } from "../catalog/model";
import {
  Finder,
  Filter,
  choices,
  Icon,
  Notice,
  Modal,
  Card,
  photo,
  productUrl,
  useTask,
} from "../catalog/ui";
import { Inline, Bulk } from "./Prices";

const states = { ...statuses, blocked: "Раздел скрыт" };
const statusOf = (db, p) =>
  p.status === "live" && !visible(db, p) ? "blocked" : p.status;
export function Status({ p }) {
  const { db } = useAdmin();
  const key = statusOf(db, p);
  const Mark = {
    live: CheckCircle2,
    draft: FilePenLine,
    hidden: EyeOff,
    archive: Archive,
    blocked: EyeOff,
  }[key];
  return (
    <span className={"status line " + key}>
      <Mark />
      {states[key]}
    </span>
  );
}
const initial = { q: "", category: "", factory: "", status: "", sort: "" };
const sorts = {
  "": "Сначала новые",
  name: "По названию",
  asc: "Сначала дешевле",
  desc: "Сначала дороже",
};
function compare(sort) {
  if (sort === "name") return (a, b) => a.name.localeCompare(b.name, "ru");
  if (!sort) return () => 0;
  return (a, b) =>
    !a.amount || !b.amount
      ? Number(!a.amount) - Number(!b.amount)
      : (a.amount - b.amount) * (sort === "asc" ? 1 : -1);
}

export default function Products() {
  const { db, open, notify, save, load } = useAdmin();
  const [filters, set] = useState(initial),
    [expanded, expand] = useState(false);
  const [selected, select] = useState([]),
    [modal, show] = useState(null);
  const { run, error, busy, setError } = useTask();
  const mainCheck = useRef();
  const { q, category, factory, status, sort } = filters;
  const list = db.products
    .filter(
      (p) =>
        normalized(p.name + " " + p.sku).includes(normalized(q)) &&
        (!category || category === p.category) &&
        (!factory || factory === p.factory) &&
        (!status || statusOf(db, p) === status),
    )
    .sort(compare(sort));
  const selectable = list
    .filter((p) => p.status !== "archive")
    .map((p) => p.id);
  const picked = db.products.filter(
    (p) => selected.includes(p.id) && p.status !== "archive",
  );
  const all =
    selectable.length > 0 && selectable.every((id) => selected.includes(id));
  useEffect(() => {
    if (mainCheck.current)
      mainCheck.current.indeterminate =
        !all && selectable.some((id) => selected.includes(id));
  });
  const count = [category, factory, status, sort].filter(Boolean).length;
  const field = (k) => ({
    value: filters[k],
    onChange: (v) => set({ ...filters, [k]: v }),
  });
  const reset = () => {
    set(initial);
    document.querySelector(".finder input")?.focus();
  };
  const close = () => {
    show(null);
    setError(null);
  };
  const item = modal?.item;
  const action = (act, next) =>
    run(async () => {
      const { id, db: updated } = await save({
        action: act,
        kind: "products",
        entry: { ...item, status: next },
      });
      close();
      if (act === "copy") {
        open(byId(updated.products, id), "more-" + item.id);
        notify({ text: "Копия сохранена в черновиках" });
        return;
      }
      if (act === "delete" || next === "archive")
        select(selected.filter((x) => x !== item.id));
      notify({
        text:
          act === "delete"
            ? "Товар удалён"
            : title(item) +
              " · " +
              states[statusOf(updated, byId(updated.products, id))],
        id,
      });
      if (act === "delete") document.getElementById("add").focus();
    });
  return (
    <main className="wrap">
      <div className="pageTitle between">
        <div className="line">
          <h1>Товары</h1>
          <span className="count">{list.length}</span>
        </div>
        <button id="add" className="primary" onClick={() => open()}>
          <Plus />
          Добавить товар
        </button>
      </div>
      <div className={"filters productFilters" + (expanded ? " expanded" : "")}>
        <Finder {...field("q")} />
        <button
          className="mobile filter"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <SlidersHorizontal />
          {count || ""}
          <span className="sr">Фильтры и сортировка</span>
        </button>
        <Filter
          label="Категория"
          {...field("category")}
          options={choices(db.categories, "Все категории")}
        />
        <Filter
          label="Фабрика"
          {...field("factory")}
          options={choices(db.factories, "Все фабрики")}
        />
        <Filter
          label="Статус"
          {...field("status")}
          options={{ "": "Все статусы", ...states }}
        />
        <Filter
          icon={ArrowDownUp}
          label="Сортировка"
          {...field("sort")}
          options={sorts}
        />
        {(!!count || q) && (
          <button className="reset" onClick={reset}>
            Сбросить
          </button>
        )}
      </div>
      {db.demo && (
        <small className="demo">
          Тестовый каталог · Модели и цены для примера
        </small>
      )}
      {picked.length > 0 && (
        <div className="selection between">
          <strong>Выбрано {picked.length}</strong>
          <button
            className="primary"
            onClick={() => show({ kind: "bulk", items: picked })}
          >
            Изменить цены
          </button>
          <button aria-label="Снять выделение" onClick={() => select([])}>
            <X />
            <span>Снять выделение</span>
          </button>
        </div>
      )}
      {list.length ? (
        <div className="tableBox panel">
          <table>
            <thead>
              <tr>
                <th>
                  <label className="check">
                    <input
                      aria-label="Выбрать все доступные товары на экране"
                      ref={mainCheck}
                      type="checkbox"
                      checked={all}
                      disabled={!selectable.length}
                      onChange={() =>
                        select(
                          all
                            ? selected.filter((id) => !selectable.includes(id))
                            : [...new Set([...selected, ...selectable])],
                        )
                      }
                    />
                  </label>
                </th>
                <th>Модель</th>
                <th>Категория</th>
                <th>Фабрика</th>
                <th className="right">Цена</th>
                <th>Статус</th>
                <th aria-label="Действия" />
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const checked =
                  p.status !== "archive" && selected.includes(p.id);
                const cat = byId(db.categories, p.category)?.name;
                const maker = byId(db.factories, p.factory)?.name;
                return (
                  <tr key={p.id} className={checked ? "selected" : ""}>
                    <td>
                      {p.status !== "archive" && (
                        <label className="check">
                          <input
                            aria-label={"Выбрать " + title(p)}
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              select(
                                checked
                                  ? selected.filter((x) => x !== p.id)
                                  : [...selected, p.id],
                              )
                            }
                          />
                        </label>
                      )}
                    </td>
                    <td>
                      <div className="model">
                        <button
                          className="thumbnail"
                          aria-label={"Предпросмотр " + title(p)}
                          onClick={() => show({ kind: "view", item: p })}
                        >
                          {p.cover ? (
                            <img src={photo(p.cover, true, true)} alt="" />
                          ) : (
                            <ImageIcon />
                          )}
                        </button>
                        <button
                          className="modelName"
                          id={"edit-" + p.id}
                          onClick={() =>
                            p.status === "archive"
                              ? show({ kind: "menu", item: p })
                              : open(p, "edit-" + p.id)
                          }
                        >
                          <strong>{title(p)}</strong>
                          <small>{p.sku || "Без артикула"}</small>
                          <small className="mobile">
                            {[cat, maker].filter(Boolean).join(" · ")}
                          </small>
                        </button>
                      </div>
                    </td>
                    <td>{cat || "—"}</td>
                    <td>{maker || "—"}</td>
                    <td className="right">
                      <Inline p={p} />
                    </td>
                    <td>
                      <Status p={p} />
                    </td>
                    <td>
                      <Icon
                        icon={Ellipsis}
                        id={"more-" + p.id}
                        aria-haspopup="dialog"
                        label={"Действия · " + title(p)}
                        onClick={() => show({ kind: "menu", item: p })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="panel empty">
          <h2>
            {db.products.length
              ? "Ничего не найдено"
              : "Здесь пока нет товаров"}
          </h2>
          {db.products.length ? (
            <button onClick={reset}>Сбросить фильтры</button>
          ) : (
            <p>Нажмите «Добавить товар», чтобы заполнить первую карточку.</p>
          )}
        </div>
      )}
      {modal?.kind === "bulk" && (
        <Bulk
          items={modal.items}
          close={close}
          done={() => {
            close();
            select([]);
          }}
        />
      )}
      {modal?.kind === "view" && (
        <Modal heading="Предпросмотр" close={close} variant="preview">
          <Status p={item} />
          <Card db={db} p={item} preview />
        </Modal>
      )}
      {modal?.kind === "menu" && (
        <Modal
          heading={title(item)}
          close={close}
          locked={busy}
          variant="commands"
        >
          <Status p={item} />
          <fieldset disabled={busy}>
            {item.status !== "archive" && (
              <button
                onClick={() => {
                  close();
                  open(item, "more-" + item.id);
                }}
              >
                <Pencil />
                Редактировать
              </button>
            )}
            <button onClick={() => show({ kind: "view", item })}>
              <Eye />
              Предпросмотр
            </button>
            {visible(db, item) && (
              <a href={productUrl(item)} target="_blank" rel="noopener">
                <ExternalLink />
                Открыть на витрине
              </a>
            )}
            <button onClick={() => action("copy")}>
              <Copy />
              Создать копию
            </button>
            {item.status === "live" && (
              <button onClick={() => action("save", "hidden")}>
                <EyeOff />
                Скрыть с витрины
              </button>
            )}
            {item.status === "hidden" && (
              <button onClick={() => action("save", "live")}>
                <Eye />
                Вернуть на витрину
              </button>
            )}
            {item.status === "archive" ? (
              <>
                <button onClick={() => action("save", "draft")}>
                  <Undo2 />
                  Восстановить в черновик
                </button>
                <button
                  className="danger"
                  onClick={() => show({ kind: "delete", item })}
                >
                  <Trash2 />
                  Удалить навсегда
                </button>
              </>
            ) : (
              <button onClick={() => show({ kind: "archive", item })}>
                <Archive />В архив
              </button>
            )}
          </fieldset>
          <Notice error={error} />
          {error?.status === 409 && (
            <button
              onClick={() => {
                close();
                load();
              }}
            >
              Обновить список
            </button>
          )}
        </Modal>
      )}
      {["archive", "delete"].includes(modal?.kind) && (
        <Modal
          key={modal.kind}
          heading={
            modal.kind === "delete"
              ? "Удалить товар «" + title(item) + "»?"
              : "В архив · " + title(item)
          }
          close={close}
          locked={busy}
        >
          <p>
            {modal.kind === "delete"
              ? "Карточка, её цены и связь с фото будут удалены без возможности восстановления. Файлы останутся на диске, фото других товаров сохранятся."
              : "Модель пропадёт с витрины. Из архива её можно вернуть в черновики."}
          </p>
          <Notice error={error} />
          <div className="between">
            <button data-first disabled={busy} onClick={close}>
              Отмена
            </button>
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                modal.kind === "delete"
                  ? action("delete")
                  : action("save", "archive")
              }
            >
              {modal.kind === "delete" ? "Удалить товар" : "В архив"}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
