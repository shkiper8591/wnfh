import { spawn } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveElectronExecutable } from "./electron-runtime.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const resultPath = path.join(root, ".tmp-smoke-result.json");
const logPath = path.join(root, ".tmp-smoke-electron.log");
for (const file of [resultPath, logPath]) rmSync(file, { force: true });

const logFd = openSync(logPath, "w");
const electronEnv = { ...process.env };
delete electronEnv.ELECTRON_RUN_AS_NODE;
const electronPath = resolveElectronExecutable();
const child = spawn(
  electronPath,
  [".", "--smoke", `--smoke-result=${resultPath}`, ...process.argv.slice(2)],
  {
    cwd: root,
    stdio: ["ignore", logFd, logFd],
    env: electronEnv,
  },
);
closeSync(logFd);

const code = await new Promise((resolve) => {
  child.once("exit", (exitCode) => resolve(exitCode ?? 1));
  child.once("error", () => resolve(1));
});

let result;
try {
  if (existsSync(resultPath)) {
    result = JSON.parse(readFileSync(resultPath, "utf8"));
    console.log(JSON.stringify(result, null, 2));
  }
} catch (error) {
  console.error(`Не удалось прочитать результат smoke-теста: ${error.message}`);
}
if (!result) {
  console.error(`Electron завершился с кодом ${code}, результат не записан.`);
  if (existsSync(logPath)) {
    console.error(readFileSync(logPath, "utf8").split(/\r?\n/).slice(-30).join("\n"));
  }
}

for (const file of [resultPath, logPath]) rmSync(file, { force: true });
process.exitCode = result?.ok && code === 0 ? 0 : 1;
