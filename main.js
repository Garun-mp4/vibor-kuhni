import { discuss } from "./catalog/contact";
const $ = (s) => document.querySelector(s),
  all = (s) => document.querySelectorAll(s);
const icons = {
  calc: "M5 2h14a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1M8 7h8M8 12h.2M12 12h.2M16 12h.2M8 17h.2M12 17h.2M16 17h.2",
  up: "M5 19 19 5M5 5h14v14",
  down: "M12 3v18m-7-7 7 7 7-7",
  phone: "M6 3H4Q1 3 3 10T14 21q7 2 7-1v-3l-5-3-3 2q-4-2-5-5l2-3-3-5Z",
  pin: "M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0M14.4 10a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0",
  cube: "M2.8 7 12 2l9.2 5v10L12 22l-9.2-5zM3 7l9 5 9-5M12 12v10",
  play: "M7 5v14l11-7z",
  pause: "M8 5h2v14H8zM14 5h2v14h-2z",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  close: "M5 5l14 14m0-14L5 19",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  reset: "M4 4v6h6M4 10a8.3 8.3 0 1 1 .6 6",
};
const icon = (n) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${["play", "pause"].includes(n) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="${n === "pause" ? 1 : 1.7}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[n]}"/></svg>`;
all("[data-i]").forEach((i) => (i.innerHTML = icon(i.dataset.i)));
const scopes = [
  {
    title: "Квартира или дом под ключ",
    body: "Начнём с плана квартиры и бюджета. Решим, что нужно в каждой комнате, и подберём мебель и отделку в едином стиле.",
    action: "Обставить квартиру",
    topic: "Мебель под ключ",
    hint: "Пришлите план квартиры или напишите, сколько комнат нужно обставить. Обсудим стиль и бюджет.",
    text: "Хочу обставить квартиру под ключ. С чего лучше начать?",
  },
  {
    title: "Мебель для одной комнаты",
    body: "Покажите фото комнаты и скажите, что хотите оставить. Подберём мебель по размерам, проверим, хватит ли места для проходов и открытых дверец.",
    action: "Обсудить комнату",
    topic: "Мебель для комнаты",
    hint: "Расскажите, какую комнату обставляем и что из мебели уже есть. Можно начать с фотографии.",
    text: "Хочу подобрать мебель для одной комнаты.",
  },
  {
    title: "Отдельный предмет мебели",
    body: "Измерьте свободное место и пришлите фото интерьера. Поможем выбрать размер, форму и отделку. Если уже нашли модель, укажите её название.",
    action: "Подобрать мебель",
    topic: "Подбор мебели",
    hint: "Напишите, что ищете и сколько места есть в комнате. Если видели подходящую модель, пришлите ссылку или фото.",
    text: "Хочу подобрать отдельный предмет мебели.",
  },
];
// Keep the previous frame visible until the chosen photo can be painted.
function photoSwitch(controls, stack, onSelect) {
  const buttons = all(controls);
  const photos = all(stack + " img");
  let selected = 0;
  buttons.forEach((button, index) => {
    button.onclick = async () => {
      if (selected === index) return;
      selected = index;
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === index));
      onSelect?.(index);
      const photo = photos[index];
      photo.loading = "eager";
      await photo.decode().catch(() => {});
      if (index !== selected) return;
      photos.forEach((img, i) => img.setAttribute("aria-hidden", i !== index));
    };
  });
}
photoSwitch(".photo-switch button", ".finishes");
let choice = 0;
const panel = $("#scope-detail");
photoSwitch(".scopes button", ".scenery", (i) => {
  choice = i;
  const item = scopes[i];
  panel.querySelector("h3").textContent = item.title;
  panel.querySelector("p").textContent = item.body;
  panel.querySelector("a").hidden = i !== 2;
  panel.querySelector("button").firstChild.nodeValue = item.action;
});
all("[data-talk]").forEach(
  (b) => (b.onclick = () => discuss(panel.contains(b) ? scopes[choice] : {})),
);
all("dialog").forEach((d) => {
  d.querySelector(".close").onclick = () => d.close();
  d.onclick = (e) => {
    if (e.target === d) d.close();
  };
});
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const video = $("video"),
  player = $("#player");
const portrait = matchMedia("(max-width:700px)");
let autoplay = !motion.matches && !navigator.connection?.saveData,
  visible = true;
function loadFilm() {
  const url = portrait.matches ? "/studio-mobile" : "/studio";
  video.poster = url + ".webp";
  video.src = url + ".mp4";
  video.muted = true;
  play();
}
function play() {
  if (autoplay && visible && !document.hidden && !$("dialog[open]"))
    video.play().catch(() => {});
  else video.pause();
}
portrait.onchange = loadFilm;
player.onclick = () => {
  autoplay = video.paused;
  play();
};
for (const ev of ["play", "pause"])
  video.addEventListener(ev, () => {
    player.querySelector("i").innerHTML = icon(video.paused ? "play" : "pause");
    player.setAttribute(
      "aria-label",
      video.paused ? "Воспроизвести видео" : "Пауза",
    );
  });
video.ontimeupdate = () => {
  const duration = Number.isFinite(video.duration) ? video.duration : 28;
  $(".track b").style.transform =
    "scaleX(" + video.currentTime / duration + ")";
  $("#time").textContent =
    "00:" +
    String(Math.ceil(Math.max(0, duration - video.currentTime))).padStart(
      2,
      "0",
    );
};
document.addEventListener("visibilitychange", play);
const dialogs = new MutationObserver(play);
all("dialog").forEach((d) =>
  dialogs.observe(d, { attributes: true, attributeFilter: ["open"] }),
);
dialogs.observe($("#root"), { childList: true });
new IntersectionObserver(([e]) => {
  visible = e.isIntersecting;
  play();
}).observe($(".hero"));
loadFilm();

const works = [
  ["Тёплый дуб", "Угловая кухня", [18, 17]],
  ["Шкаф и кухня", "Мебель для двух комнат", [6, 3, 4]],
  ["Мягкий графит", "Кухня с чёрной мойкой", [8, 7]],
  ["Светлый ясень", "Прямая кухня", [9, 10]],
  ["Светлое дерево", "Кухня с фартуком под мрамор", [16, 15]],
  ["Песочный глянец", "Кухня с пеналом", [0, 1, 2]],
  ["Пудровый оттенок", "Кухня с обеденной зоной", [21, 20]],
];
const gallery = $("#gallery");
const photo = gallery.querySelector("img");
let group, frame;
function show(step = 0) {
  const [name, , photos] = works[group];
  frame = (frame + step + photos.length) % photos.length;
  photo.src = "/" + photos[frame] + ".jpg";
  photo.alt = name;
  gallery.querySelector("span").textContent =
    name + " · " + (frame + 1) + " / " + photos.length;
}
function openWork(i) {
  group = i;
  frame = 0;
  show();
  gallery.showModal();
}
$("#origin").onclick = () => openWork(0);
$("#kitchen-photos").onclick = () =>
  openWork(works.findIndex(([, , photos]) => photos.includes(16)));
let start;
photo.addEventListener("touchstart", (event) => {
  start = event.touches.length === 1 ? event.touches[0] : null;
});
photo.addEventListener("touchend", (event) => {
  if (!start) return;
  const dx = event.changedTouches[0].clientX - start.clientX;
  const dy = event.changedTouches[0].clientY - start.clientY;
  start = null;
  if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) show(dx < 0 ? 1 : -1);
});
gallery.querySelector("div button").onclick = () => show(-1);
gallery.querySelector("div button:last-child").onclick = () => show(1);
document.addEventListener("keydown", (e) => {
  if (gallery.open && ["ArrowLeft", "ArrowRight"].includes(e.key))
    show(e.key === "ArrowRight" ? 1 : -1);
});
works.forEach(([name, desc, photos], i) => {
  const button = document.createElement("button");
  button.innerHTML = `<div><img loading="lazy" src="/${photos[0]}.jpg" alt="${desc}"><span class="circle">${icon("plus")}</span></div><strong>${name}</strong>${desc}`;
  button.onclick = () => openWork(i);
  $("#works").append(button);
});
all(".arrows").forEach((el) => {
  const rail = $("#" + el.dataset.row);
  el.innerHTML = `<button class="circle" aria-label="Назад">${icon("left")}</button><button class="circle" aria-label="Вперёд">${icon("right")}</button>`;
  const [prev, next] = el.children;
  const update = () => {
    prev.disabled = rail.scrollLeft <= 1;
    next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
  };
  const move = (sign) =>
    rail.scrollBy({
      left: sign * (rail.children[1].offsetLeft - rail.children[0].offsetLeft),
      behavior: motion.matches ? "instant" : "smooth",
    });
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  rail.onscroll = update;
  new ResizeObserver(update).observe(rail);
});
import "./calculator.js";
import "./forms.css";

const viewer = $("#model"),
  caption = $(".stage small");
const host = $("#canvas"),
  poster = host.querySelector("img"),
  tools = $(".tools");
const angles = [...all("#views button")];
const original = caption.textContent;
let selected = 0,
  started = false,
  live = false;
function preview(i) {
  selected = i;
  poster.src = "/kitchen-" + i + ".webp";
  poster.toggleAttribute("data-detail", i !== 0);
  poster.alt = "3D-модель кухни · " + angles[i].textContent;
  angles.forEach((b, j) => {
    b.classList.toggle("active", i === j);
    b.setAttribute("aria-pressed", i === j);
  });
}
function stills() {
  live = false;
  tools.hidden = true;
  host.replaceChildren(poster);
  preview(selected);
  angles.forEach((b) => (b.onclick = null));
  $(".model-text p").textContent =
    "Угловая кухня с фасадами под дуб и техникой в пенале. Выберите ракурс, чтобы рассмотреть детали.";
  caption.textContent = "Ракурсы 3D-модели";
}
angles.forEach((b, i) =>
  b.addEventListener("click", () => {
    selected = i;
    if (!live) preview(i);
  }),
);
async function openViewer() {
  if (started) return;
  started = true;
  observer.disconnect();
  const timer = setTimeout(() => {
    if (!live) caption.textContent = "Ракурсы 3D-модели";
  }, 3500);
  try {
    const kitchen = await import("./kitchen.js");
    await kitchen.start(host, motion.matches, () => selected, stills);
    live = true;
    tools.hidden = false;
    caption.textContent = original;
    $(".model-text p").textContent =
      "Угловая кухня с фасадами под дуб и техникой в пенале. Поверните модель, чтобы рассмотреть планировку.";
  } catch (error) {
    console.warn("Интерактивный режим недоступен", error);
    stills();
  } finally {
    clearTimeout(timer);
  }
}
const observer = new IntersectionObserver(
  (entries) => {
    if (entries.some((entry) => entry.isIntersecting)) openViewer();
  },
  { rootMargin: "350px" },
);
if (location.hash === "#model") {
  openViewer();
  // Align after the dynamically inserted gallery has settled.
  requestAnimationFrame(() => viewer.scrollIntoView({ behavior: "instant" }));
} else observer.observe(viewer);
window.addEventListener("hashchange", () => {
  if (location.hash === "#model") openViewer();
});
