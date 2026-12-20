import { homedir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.js";
import { redirectOldLinks } from "./redirect.js";
const home = join(
  process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
  "VyborKuhni",
  "catalog",
);
const { url, server } = await serve(home);
const redirect = redirectOldLinks(url);
redirect.on("error", (e) => {
  console.warn("Старый адрес 5186 недоступен. Используйте", url, e.code);
});
server.on("close", () => redirect.close());
console.log(
  "Локальный каталог",
  home,
  "\nУправление",
  url + "/admin/",
  "\nВитрина",
  url + "/catalog/",
);
