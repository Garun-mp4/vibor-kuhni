const link = document.querySelector("[data-factory]");
fetch("/api/catalog")
  .then((r) => r.json())
  .then((db) => {
    const id = link.dataset.factory;
    const count = db.products.filter((p) => !id || p.factory === id).length;
    if (!count && !id) return;
    if (id && !db.factories.some((f) => f.id === id)) return;
    link.hidden = false;
    if (id) link.textContent = "Модели в каталоге (" + count + ") →";
  })
  .catch(() => {});
