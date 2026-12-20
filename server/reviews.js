import { parse } from "node-html-parser";

const widget = "https://yandex.ru/maps-reviews-widget/103285285782?comments";

export function readReviews(html) {
  const doc = parse(html);
  const text = (node, selector) => node.querySelector(selector)?.text.trim();
  const rating = text(doc, ".mini-badge__stars-count");
  if (!/^[0-5]([,.]\d)?$/.test(rating)) throw Error("Нет рейтинга");
  const reviews = doc
    .querySelectorAll(".comment")
    .map((item) => ({
      name: text(item, ".comment__name"),
      date: text(item, ".comment__date"),
      text: text(item, ".comment__text"),
      stars: item.querySelectorAll('.comment__stars [class="stars-list__star"]')
        .length,
    }))
    .filter((item) => item.name && item.text);
  return { rating, count: text(doc, ".mini-badge__rating"), reviews };
}

let cached = null;
let refreshAt = 0;
let pending;
export async function getReviews() {
  if (Date.now() < refreshAt) return cached;
  if (!pending) {
    pending = fetch(widget, { signal: AbortSignal.timeout(5000) })
      .then(async (response) => {
        if (!response.ok) throw Error("Виджет недоступен");
        cached = readReviews(await response.text());
        refreshAt = Date.now() + 3600000;
      })
      .catch(() => {
        refreshAt = Date.now() + 60000;
      })
      .finally(() => {
        pending = null;
      });
  }
  await pending;
  return cached;
}
