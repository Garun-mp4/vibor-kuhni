const calc = document.querySelector("#calc");
const form = calc.querySelector("form");
const range = form.querySelector("#meters");
const price = new Intl.NumberFormat("ru-RU");
const demoRates = [42000, 59000, 84000];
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
  const cost = meters * demoRates[form.elements.finish.value] + corners * 16000;
  const edge = (k) => price.format(Math.round((k * cost) / 1000) * 1000);
  calc.querySelector("#total").value = edge(0.9) + " – " + edge(1.1) + " ₽";
}
update();
form.oninput = update;
document
  .querySelectorAll("[data-calc]")
  .forEach((btn) => (btn.onclick = () => calc.showModal()));
for (const f of [form, document.querySelector(".quick")]) {
  const phone = f.querySelector("input[type=tel]");
  const message = f.parentNode.querySelector(".feedback");
  phone.oninput = () => {
    message.textContent = "";
    phone.removeAttribute("aria-invalid");
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const digits = phone.value.replace(/\D/g, "");
    if (
      !/^[+\d\s()–-]+$/.test(phone.value) ||
      !/^([78]?\d{10})$/.test(digits)
    ) {
      message.textContent = "Укажите номер с кодом города или оператора.";
      phone.setAttribute("aria-invalid", true);
      phone.focus();
    } else {
      phone.value = "";
      message.textContent =
        "Демоверсия. Заявка не отправлена, номер не сохранён.";
    }
    if (f === form) message.scrollIntoView({ block: "nearest" });
  };
}
