import React, { useState, useRef } from "react";
import { Star, Trash2, ArrowLeft, ArrowRight, ImagePlus } from "lucide-react";
import { limits, maxBytes, maxPhotos } from "../catalog/model";
import { Icon, Modal, Notice, api, photo } from "../catalog/ui";

export default function Photos({
  files,
  cover,
  update,
  busy,
  setBusy,
  error,
  single = false,
}) {
  const ref = useRef(),
    drag = useRef(null);
  const [failed, fail] = useState([]),
    [view, zoom] = useState(null),
    [remove, ask] = useState(null);
  async function upload(batch, retry = false) {
    setBusy(true);
    const next = [...files],
      bad = retry ? failed.filter((x) => x.file !== batch[0]) : [];
    for (const file of batch) {
      try {
        if (next.length >= (single ? 1 : maxPhotos))
          throw new Error("Нет места. Удалите лишнее фото.");
        if (file.size > maxBytes) throw new Error("Размер больше 10 МБ.");
        const result = await api("upload", file);
        next.push(result.id);
      } catch (e) {
        bad.push({ file, message: e.message });
      }
    }
    if (next.length !== files.length) update(next, cover || next[0]);
    fail(bad);
    setBusy(false);
  }
  function move(i, to) {
    if (i === null || i === to || busy) return;
    const next = files.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    update(next, cover);
  }
  function drop(e, to) {
    e.preventDefault();
    if (drag.current !== null) move(drag.current, to);
    else if (!busy && e.dataTransfer.files.length)
      upload([...e.dataTransfer.files]);
    drag.current = null;
  }
  function erase() {
    const next = files.filter((f) => f !== remove);
    update(next, remove === cover ? next[0] || "" : cover);
    ask(null);
  }
  return (
    <div className="photos stack">
      <small>
        {limits}
        {!single && " · до " + maxPhotos + " фото"}
      </small>
      <input
        type="file"
        hidden
        multiple={!single}
        accept="image/png,image/jpeg,image/webp"
        ref={ref}
        onChange={(e) => {
          const batch = [...e.target.files];
          e.target.value = "";
          if (batch.length) upload(batch);
        }}
      />
      <div
        className="images"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => drop(e, files.length - 1)}
      >
        {files.map((f, i) => (
          <div
            key={f}
            className="frame"
            draggable={!single && !busy}
            onDragStart={() => (drag.current = i)}
            onDragEnd={() => (drag.current = null)}
            onDrop={(e) => {
              e.stopPropagation();
              drop(e, i);
            }}
          >
            <button
              type="button"
              className="shot"
              onClick={() => zoom(f)}
              aria-label={"Открыть фото " + (i + 1)}
            >
              <img draggable="false" alt="" src={photo(f, true, true)} />
            </button>
            {!single && (
              <button
                type="button"
                className="cover"
                disabled={busy}
                aria-pressed={cover === f}
                onClick={() => update(files, f)}
                aria-label={"Сделать обложкой фото " + (i + 1)}
              >
                <Star />
                {cover === f ? "Обложка" : "На обложку"}
              </button>
            )}
            <div className="line">
              {!single && (
                <>
                  <Icon
                    label={"Раньше · фото " + (i + 1)}
                    icon={ArrowLeft}
                    disabled={i === 0 || busy}
                    onClick={() => move(i, i - 1)}
                  />
                  <Icon
                    label={"Позже · фото " + (i + 1)}
                    icon={ArrowRight}
                    disabled={i === files.length - 1 || busy}
                    onClick={() => move(i, i + 1)}
                  />
                </>
              )}
              <Icon
                label={"Удалить фото " + (i + 1)}
                icon={Trash2}
                disabled={busy}
                onClick={() => ask(f)}
              />
            </div>
          </div>
        ))}
        {files.length < (single ? 1 : maxPhotos) && (
          <button
            type="button"
            id={single ? "offerPhoto" : "photos"}
            className={"upload" + (!files.length ? " wide" : "")}
            disabled={busy}
            onClick={() => ref.current.click()}
          >
            <ImagePlus />
            {busy ? "Загружаем…" : files.length ? "Ещё фото" : "Добавить фото"}
          </button>
        )}
      </div>
      <Notice error={error} />
      {failed.map(({ file, message }, i) => (
        <div key={i}>
          <Notice error={file.name + " · " + message} />
          <button
            type="button"
            disabled={busy}
            onClick={() => upload([file], true)}
          >
            Повторить
          </button>{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => fail(failed.filter((x) => x.file !== file))}
          >
            Пропустить
          </button>
        </div>
      ))}
      {view && (
        <Modal heading="Фотография" variant="zoom" close={() => zoom(null)}>
          <img src={photo(view, false, true)} alt="Снимок целиком" />
        </Modal>
      )}
      {remove && (
        <Modal
          heading={
            remove === cover && !single ? "Убрать обложку?" : "Убрать фото?"
          }
          close={() => ask(null)}
        >
          <p>
            {remove === cover && !single
              ? files.length === 1
                ? "Для публикации понадобится новая обложка."
                : "Первое оставшееся фото станет обложкой."
              : "Фото исчезнет после сохранения."}{" "}
            У других товаров оно останется.
          </p>
          <div className="between">
            <button type="button" data-first onClick={() => ask(null)}>
              Отмена
            </button>
            <button type="button" className="primary" onClick={erase}>
              Убрать фото
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
