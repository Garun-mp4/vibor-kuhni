import { discuss } from "./catalog/contact";
const calc = document.querySelector("#calc");
const form = calc.querySelector("form");
const range = form.querySelector("#meters");
const price = new Intl.NumberFormat("ru-RU");
const demoRates = [42000, 59000, 84000];
function parameters() {
  const plan = ["прямая", "угловая", "П-образная"][form.elements.plan.value];
  const finish = ["ЛДСП", "МДФ", "шпон"][form.elements.finish.value];
  return (
    "Хочу уточнить стоимость кухни. Планировка — " +
    plan +
    ", длина — " +
    calc.querySelector("#length").value +
    ", фасады — " +
    finish +
    "."
  );
}
function update() {
  const corners = Number(form.elements.plan.value);
  range.min = [1.5, 2.4, 3.6][corners];
  range.max = [6, 9, 12][corners];
  const meters = Number(range.value);
  calc.querySelector("#length").value =
    meters.toFixed(1).replace(".", ",") + " м";
  calc.querySelector("#hint").textContent =
    ["Длина вдоль стены", "Сумма длин двух сторон", "Сумма длин трёх сторон"][
      corners
    ] +
    " · " +
    range.min.replace(".", ",") +
    "–" +
    range.max +
    " м";
  if (calc.querySelector(".cost").hidden) {
    calc.querySelector("#total").value = "";
    return;
  }
  const cost = meters * demoRates[form.elements.finish.value] + corners * 16000;
  const edge = (k) => price.format(Math.round((k * cost) / 1000) * 1000);
  calc.querySelector("#total").value = edge(0.9) + " – " + edge(1.1) + " ₽";
}
update();
form.oninput = update;
document
  .querySelectorAll("[data-calc]")
  .forEach((btn) => (btn.onclick = () => calc.showModal()));
form.onsubmit = (e) => {
  e.preventDefault();
  calc.close();
  discuss({
    topic: "Расчёт кухни",
    text: parameters(),
    hint: "Мы уточним наполнение шкафов и технику. Если есть план кухни, приложите его к сообщению.",
  });
};
