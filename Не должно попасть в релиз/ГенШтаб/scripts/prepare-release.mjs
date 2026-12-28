import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releaseDir = path.join(root, "release");
const unpackedDir = path.join(releaseDir, "win-unpacked");
const appDir = path.join(releaseDir, "app");
const debugFile = path.join(releaseDir, "builder-debug.yml");

const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const now = new Date();
const stamp = [
  now.getUTCFullYear(),
  String(now.getUTCMonth() + 1).padStart(2, "0"),
  String(now.getUTCDate()).padStart(2, "0"),
  "-",
  String(now.getUTCHours()).padStart(2, "0"),
  String(now.getUTCMinutes()).padStart(2, "0"),
  String(now.getUTCSeconds()).padStart(2, "0"),
].join("");

if (existsSync(unpackedDir)) {
  rmSync(appDir, { recursive: true, force: true });
  renameSync(unpackedDir, appDir);
}
if (!existsSync(appDir)) {
  throw new Error("Не найдена папка release/app или release/win-unpacked.");
}
writeFileSync(path.join(appDir, "runtime-version.txt"), `${pkg.version}-${stamp}\n`, "utf8");
rmSync(debugFile, { force: true });
console.log(`[ГенШтаб] Быстрый runtime готов: release/app (${pkg.version}-${stamp})`);
