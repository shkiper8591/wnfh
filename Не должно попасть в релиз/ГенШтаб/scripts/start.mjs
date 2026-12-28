import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveElectronExecutable } from "./electron-runtime.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const electronPath = resolveElectronExecutable();

const child = spawn(electronPath, ["."], {
  cwd: root,
  stdio: "inherit",
  env,
});
child.once("exit", (code) => {
  process.exit(code ?? 1);
});
child.once("error", (error) => {
  console.error(`Electron не запустился: ${error.message}`);
  process.exit(1);
});
