import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { buildElectron } from "./build-electron.mjs";
import { resolveElectronExecutable } from "./electron-runtime.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = await createServer({ root });
await server.listen();

const localUrl = server.resolvedUrls?.local.find((url) =>
  url.startsWith("http://127.0.0.1:"),
);
const devServerUrl = localUrl ?? "http://127.0.0.1:5173/";
await buildElectron();

console.log(`[ГенШтаб] Vite: ${devServerUrl}. Закройте окно Electron для остановки.`);
const electronEnv = { ...process.env };
delete electronEnv.ELECTRON_RUN_AS_NODE;
const electronPath = resolveElectronExecutable();
const child = spawn(
  electronPath,
  [".", `--dev-server-url=${devServerUrl}`, ...process.argv.slice(2)],
  {
    cwd: root,
    stdio: "inherit",
    env: electronEnv,
  },
);

let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  await server.close();
  process.exit(code);
}

child.on("exit", (code) => {
  void stop(code ?? 0);
});
child.on("error", (error) => {
  console.error(`[ГенШтаб] Electron не запустился: ${error.message}`);
  void stop(1);
});
process.on("SIGINT", () => child.kill());
process.on("SIGTERM", () => child.kill());
