export const statuses = {
  draft: "Черновик",
  live: "На сайте",
  hidden: "Скрыт",
  archive: "В архиве",
};
export const modes = { exact: "Точная", from: "От", request: "По запросу" };
export const units = ["шт.", "комплект", "пог. м", "м²", "пара"];
export const templates = {
  bed: "Кровать",
  table: "Стол",
  kitchen: "Кухня",
  other: "Общий",
};
export const specNames = {
  bed: ["Габариты, см", "Спальное место, см", "Основание", "Матрас"],
  table: [
    "Длина, см",
    "Ширина, см",
    "Высота, см",
    "Длина в разложенном виде, см",
  ],
  kitchen: ["Планировка", "Фасады", "Состав предложения"],
  other: ["Габариты, см", "Материал", "Цвет"],
};
export const emptyProduct = () => ({
  name: "",
  sku: "",
  category: "",
  factory: "",
  status: "draft",
  description: "",
  contents: "",
  custom: false,
  extendable: false,
  mode: "exact",
  amount: null,
  unit: units[0],
  specs: {},
  extras: [],
  photos: [],
  cover: "",
});
export const title = (p) => p.name || "Без названия";
export const byId = (items, id) => items.find((x) => x.id === id);
export function visible(db, p) {
  return (
    p.status === "live" &&
    !!byId(db.categories, p.category)?.visible &&
    !!byId(db.factories, p.factory)?.visible
  );
}
export function info(db, p) {
  const template = byId(db.categories, p.category)?.template || "other";
  return specNames[template].filter(
    (_, i) => template !== "table" || i !== 3 || p.extendable,
  );
}
export const normalized = (s) =>
  s.trim().replace(/\s+/gu, " ").toLocaleLowerCase("ru");
export function parsePrice(raw) {
  const value = raw.trim().replace(/\s*₽$/u, "");
  if (
    !/^(?:\d{1,9}|\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,2})(?:[,.]\d{1,2})?$/u.test(
      value,
    )
  )
    return null;
  const [whole, fraction = ""] = value.replace(/\s/g, "").split(/[,.]/);
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0")) || null;
}
export const validPrice = (n) =>
  Number.isSafeInteger(n) && n > 0 && n <= 99999999999;
export function rub(n) {
  if (!validPrice(n)) return "";
  return (
    Math.floor(n / 100)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") +
    (n % 100 ? "," + String(n % 100).padStart(2, "0") : "")
  );
}
export const price = (p) =>
  p.mode === "request"
    ? modes.request
    : !p.amount
      ? "Указать цену"
      : (p.mode === "from" ? "от\u00a0" : "") + rub(p.amount) + "\u00a0₽";
export const priceError = "Введите сумму от 0,01 до 999 999 999,99 ₽.";
export const maxPhotos = 12;
export const maxBytes = 10 * 1024 * 1024;
export const limits = "JPEG, PNG или WebP · до 10 МБ и 40 Мп на файл";
export function errors(db, p, publish) {
  const e = {};
  if (publish) {
    if (!p.name.trim()) e.name = "Введите название.";
    if (!p.category) e.category = "Выберите категорию.";
    if (!p.factory) e.factory = "Выберите фабрику.";
    if (!p.cover || !p.photos.includes(p.cover))
      e.photos = "Добавьте фото и выберите обложку.";
    if (!p.description.trim()) e.description = "Добавьте описание.";
  }
  if (
    p.sku.trim() &&
    p.factory &&
    db.products.some(
      (x) =>
        x.id !== p.id &&
        x.factory === p.factory &&
        normalized(x.sku) === normalized(p.sku),
    )
  )
    e.sku = "У этой фабрики уже есть товар с таким артикулом.";
  if (
    p.mode !== "request" &&
    (publish || p.amount !== null) &&
    !validPrice(p.amount)
  )
    e.amount = priceError + " Или выберите «По запросу».";
  return e;
}
export function moscowDate(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function phase(a, today = moscowDate()) {
  return !a.enabled
    ? "Снята с показа"
    : today < a.start
      ? "Запланирована"
      : today > a.end
        ? "Завершена"
        : "Действует";
}
export const applies = (a, p) =>
  a.category ? a.category === p.category : a.products.includes(p.id);
export const displayDate = (s) => s?.split("-").reverse().join(".");
