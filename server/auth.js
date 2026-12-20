import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { check } from "./store.js";

const derive = promisify(scrypt);
const params = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 ** 2 };
const invalid = "Неверная почта или пароль.";
const legacy = (record) => Boolean(record && !record.startsWith("{"));

async function matches(record, email, password) {
  // Старые базы хранят только salt:hash с исходными параметрами scrypt.
  if (legacy(record)) {
    const [salt, hash] = record.split(":");
    const value = await derive(password, salt, 64);
    return timingSafeEqual(value, Buffer.from(hash, "hex"));
  }
  const account = JSON.parse(record);
  const value = await derive(password, account.salt, 64, params);
  return (
    timingSafeEqual(value, Buffer.from(account.hash, "hex")) &&
    email === account.email
  );
}

function normalizeEmail(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  const [name, domain, extra] = email.split("@");
  check(
    email.length <= 254 &&
      name.length <= 64 &&
      /^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+$/.test(name) &&
      !name.startsWith(".") &&
      !name.endsWith(".") &&
      !name.includes("..") &&
      extra === undefined &&
      domain?.includes(".") &&
      domain
        .split(".")
        .every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)),
    "Укажите почту в формате name@example.ru.",
    422,
    "email",
  );
  return email;
}

export function createAuth(store) {
  let failed = 0,
    blocked = 0,
    busy = false;

  function mode() {
    const record = store.setting("account");
    return { setup: !record, linkEmail: legacy(record) };
  }

  async function login(data) {
    check(
      !busy && blocked <= Date.now(),
      "Подождите минуту и попробуйте снова.",
      429,
    );
    const record = store.setting("account");
    const email = normalizeEmail(data.email);
    const { password } = data;
    const validLength =
      typeof password === "string" &&
      password.length >= 10 &&
      password.length <= 128;
    if (!record)
      check(
        validLength,
        "Пароль должен содержать от 10 до 128 символов.",
        422,
        "password",
      );
    busy = true;
    try {
      if (
        record &&
        (!validLength || !(await matches(record, email, password)))
      ) {
        if (++failed >= 6) {
          blocked = Date.now() + 60000;
          failed = 0;
        }
        check(false, invalid, 403);
      }
      if (!record || legacy(record)) {
        const salt = randomBytes(24).toString("base64url");
        const hash = (await derive(password, salt, 64, params)).toString("hex");
        store.saveAccount(record, { email, salt, hash });
      }
      failed = 0;
    } finally {
      busy = false;
    }
  }

  return { mode, login };
}
