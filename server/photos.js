import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { mkdirSync, existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { maxBytes, limits } from "../catalog/model.js";

export function imageStore(home) {
  const dir = join(home, "images");
  mkdirSync(dir, { recursive: true });
  const path = (id, small = false) =>
    join(dir, id + (small ? "-thumb" : "") + ".webp");
  const has = (id) =>
    typeof id === "string" &&
    /^[a-f0-9-]{36}$/.test(id) &&
    existsSync(path(id)) &&
    existsSync(path(id, true));
  async function add(bytes) {
    const id = randomUUID();
    let input;
    try {
      if (bytes.length > maxBytes) throw new Error();
      const source = sharp(bytes, {
        limitInputPixels: 40000000,
        failOn: "warning",
      });
      const meta = await source.metadata();
      if (!["jpeg", "webp", "png"].includes(meta.format) || meta.pages > 1)
        throw new Error();
      input = await source
        .rotate()
        .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 89 })
        .toBuffer();
    } catch {
      throw Object.assign(
        new Error(
          "Не удалось прочитать фото. " + limits + ". Выберите другой файл.",
        ),
        { status: 422 },
      );
    }
    await sharp(input)
      .resize(400, 400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(path(id, true));
    await writeFile(path(id), input);
    return id;
  }
  return { path, has, add };
}
