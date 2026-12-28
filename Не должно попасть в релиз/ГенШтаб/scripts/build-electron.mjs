import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export async function buildElectron() {
  rmSync(path.join(root, "dist-electron"), { recursive: true, force: true });
  const tsc = path.join(root, "node_modules", "typescript", "bin", "tsc");
  const code = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [tsc, "-p", path.join(root, "tsconfig.electron.json"), "--pretty", "false"],
      { cwd: root, stdio: "inherit" },
    );
    child.once("error", reject);
    child.once("exit", (exitCode) => resolve(exitCode ?? 1));
  });
  if (code !== 0) {
    throw new Error(`Сборка Electron-части завершилась с кодом ${String(code)}.`);
  }
  console.log("[ГенШтаб] Electron-часть собрана: dist-electron/");
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  await buildElectron();
}
