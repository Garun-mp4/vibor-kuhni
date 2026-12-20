import { homedir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.js";
const demo = process.argv.includes("--demo");
const home = join(
  process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
  "VyborKuhni",
  demo ? "demo" : "catalog",
);
const { url, setupFile } = await serve(home, {
  demo,
  port: demo ? 5186 : 5187,
});
console.log(
  demo ? "Тестовый каталог" : "Локальный каталог",
  home,
  "\nУправление",
  url + "/admin/",
  "\nВитрина",
  url + "/catalog/",
);
if (setupFile) console.log("Код первого входа находится в файле", setupFile);
