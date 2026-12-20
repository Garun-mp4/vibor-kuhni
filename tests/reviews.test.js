import test from "node:test";
import assert from "node:assert/strict";
import { readReviews } from "../server/reviews.js";

test("Из виджета в мобильную карточку попадают только данные и текст", () => {
  const result = readReviews(`
    <p class="mini-badge__stars-count">4,7</p>
    <a class="mini-badge__rating">7 отзывов</a>
    <div class="comment">
      <p class="comment__name">Иван</p>
      <p class="comment__date">1 мая</p>
      <div class="comment__stars"><i class="stars-list__star"></i></div>
      <p class="comment__text"><b>Сроки</b> &amp; качество</p>
    </div>
    <div class="comment"></div>`);
  assert.deepEqual(result, {
    rating: "4,7",
    count: "7 отзывов",
    reviews: [
      { name: "Иван", date: "1 мая", stars: 1, text: "Сроки & качество" },
    ],
  });
  assert.throws(() => readReviews("<html></html>"), /Нет рейтинга/);
});
