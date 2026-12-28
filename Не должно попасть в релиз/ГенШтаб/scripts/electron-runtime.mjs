import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);

/**
 * В Windows Electron запускается из обычной папки, а не из рабочей папки DSH:
 * DSH оставляет на ней Low integrity label, и Chromium падает до старта окна.
 * Кэш в LocalAppData создаётся один раз для установленной версии Electron.
 */
export function resolveElectronExecutable() {
  const bundled = require("electron");
  if (process.platform !== "win32" || process.env.ELECTRON_OVERRIDE_DIST_PATH) {
    return bundled;
  }

  const packageDir = path.dirname(require.resolve("electron/package.json"));
  const { version } = JSON.parse(
    readFileSync(path.join(packageDir, "package.json"), "utf8"),
  );
  const localAppData =
    process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
  const targetDir = path.join(
    localAppData,
    "GenShtab",
    "electron-runtime",
    version,
  );
  const executable = path.join(targetDir, "electron.exe");
  if (existsSync(executable)) return executable;

  const sourceDir = path.join(packageDir, "dist");
  if (!existsSync(sourceDir)) {
    throw new Error(
      "Electron не установлен. Выполните «pnpm install» или удалите node_modules/electron и повторите установку.",
    );
  }

  mkdirSync(path.dirname(targetDir), { recursive: true });
  const staging = `${targetDir}.tmp-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  console.log("[ГенШтаб] Готовлю безопасную копию Electron (один раз)…");
  cpSync(sourceDir, staging, { recursive: true });
  rmSync(targetDir, { recursive: true, force: true });
  renameSync(staging, targetDir);
  return executable;
}
