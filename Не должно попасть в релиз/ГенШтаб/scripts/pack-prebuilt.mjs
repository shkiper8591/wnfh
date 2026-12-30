import { createHash } from "node:crypto";
import {
  closeSync,
  createReadStream,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prebuiltDir = path.join(root, "prebuilt");
const releaseAppDir = path.join(root, "release", "app");
const runtimeArchive = path.join(prebuiltDir, "runtime.7z");
const manifestPath = path.join(prebuiltDir, "manifest.json");
const manifestOnly = process.argv.includes("--manifest-only");

// GitHub не принимает файлы больше 100 МиБ. Оставляем запас и при
// необходимости режем архив на части; лаунчер склеит их сам.
const MAX_SINGLE_BYTES = 104_000_000;
const PART_BYTES = 90_000_000;

const packageJson = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
);

function find7za() {
  const candidates = [];
  if (process.env.GENSHTAB_7ZA) candidates.push(process.env.GENSHTAB_7ZA);
  candidates.push(
    path.join(prebuiltDir, "tools", "7za.exe"),
    path.join(root, "node_modules", "7zip-bin", "win", "x64", "7za.exe"),
    "C:\\Program Files\\7-Zip\\7za.exe",
    "C:\\Program Files\\7-Zip\\7z.exe",
  );

  const localAppData =
    process.env.LOCALAPPDATA ??
    path.join(process.env.USERPROFILE ?? "", "AppData", "Local");
  const cacheRoot = path.join(localAppData, "electron-builder", "Cache");
  if (existsSync(cacheRoot)) {
    for (const entry of readdirSync(cacheRoot)) {
      if (!entry.startsWith("7zip@")) continue;
      const entryDir = path.join(cacheRoot, entry);
      for (const sub of readdirSync(entryDir)) {
        const candidate = path.join(entryDir, sub, "bin", "7za.exe");
        if (existsSync(candidate)) candidates.push(candidate);
      }
    }
  }

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }

  const where = spawnSync("where", ["7za.exe"], { encoding: "utf8" });
  if (where.status === 0) {
    const found = where.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (found) return found;
  }

  throw new Error(
    [
      "Не найден 7za.exe для упаковки встроенного runtime.",
      "Соберите portable-версию (pnpm dist) или укажите путь к 7za.exe в GENSHTAB_7ZA.",
    ].join(" "),
  );
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(file);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

function splitFile(file, basePath, partSize) {
  const parts = [];
  const fd = openSync(file, "r");
  try {
    const total = statSync(file).size;
    const chunk = 8 * 1024 * 1024;
    const buffer = Buffer.alloc(chunk);
    let remaining = total;
    let index = 1;
    while (remaining > 0) {
      const partPath = `${basePath}.${String(index).padStart(3, "0")}`;
      const out = openSync(partPath, "w");
      let partRemaining = Math.min(partSize, remaining);
      try {
        while (partRemaining > 0) {
          const toRead = Math.min(chunk, partRemaining);
          const read = readSync(fd, buffer, 0, toRead, null);
          if (read <= 0) throw new Error("Не удалось дочитать архив при нарезке.");
          writeSync(out, buffer, 0, read);
          partRemaining -= read;
          remaining -= read;
        }
      } finally {
        closeSync(out);
      }
      parts.push(path.basename(partPath));
      index += 1;
    }
  } finally {
    closeSync(fd);
  }
  return parts;
}

function removeRuntimeOutputs() {
  if (!existsSync(prebuiltDir)) return;
  for (const name of readdirSync(prebuiltDir)) {
    if (/^runtime\.7z(\.\d{3})?$/.test(name)) {
      rmSync(path.join(prebuiltDir, name), { force: true });
    }
  }
}

function readRuntimeId() {
  const versionFile = path.join(releaseAppDir, "runtime-version.txt");
  if (existsSync(versionFile)) {
    const value = readFileSync(versionFile, "utf8").trim();
    if (value) return value;
  }
  if (existsSync(manifestPath)) {
    try {
      const previous = JSON.parse(readFileSync(manifestPath, "utf8"));
      if (typeof previous.runtimeId === "string" && previous.runtimeId.trim()) {
        return previous.runtimeId.trim();
      }
    } catch {
      // Ниже будет понятная ошибка.
    }
  }
  throw new Error(
    "Не найден runtime-version.txt в release/app. Сначала выполните pnpm dist или node scripts/prepare-release.mjs.",
  );
}

function findBundledPython() {
  if (!existsSync(prebuiltDir)) return undefined;
  const match = readdirSync(prebuiltDir).find((name) =>
    /^python-.+-win64\.7z$/.test(name),
  );
  if (!match) return undefined;
  const versionMatch = /^python-(.+)-win64\.7z$/.exec(match);
  return {
    version: versionMatch ? versionMatch[1] : "unknown",
    archive: match,
    file: path.join(prebuiltDir, match),
  };
}

mkdirSync(prebuiltDir, { recursive: true });

let runtimeBytes;
let runtimeSha256;
let parts;
let runtimeId = readRuntimeId();

if (manifestOnly) {
  if (!existsSync(runtimeArchive)) {
    throw new Error(
      "Нет prebuilt/runtime.7z. Запустите упаковку без --manifest-only или скопируйте готовый runtime.7z.",
    );
  }
  runtimeBytes = statSync(runtimeArchive).size;
  runtimeSha256 = await sha256File(runtimeArchive);
  parts = ["runtime.7z"];
  console.log(`[ГенШтаб] Использую готовый prebuilt/runtime.7z (${runtimeBytes} байт).`);
} else {
  if (!existsSync(path.join(releaseAppDir, "GenShtab.exe"))) {
    throw new Error(
      "Нет release/app/GenShtab.exe. Сначала выполните pnpm dist (или pnpm build и electron-builder --win dir, затем prepare-release).",
    );
  }
  const sevenZip = find7za();
  const tempArchive = path.join(prebuiltDir, ".tmp-runtime.7z");
  rmSync(tempArchive, { force: true });
  console.log("[ГенШтаб] Упаковываю release/app в 7z (это может занять несколько минут)…");
  const result = spawnSync(
    sevenZip,
    [
      "a",
      "-t7z",
      "-mx=9",
      "-m0=lzma2:d=128m",
      "-ms=on",
      "-mmt=on",
      "-bsp0",
      tempArchive,
      ".\\*",
    ],
    {
      cwd: releaseAppDir,
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    rmSync(tempArchive, { force: true });
    throw new Error(`7za завершился с кодом ${String(result.status)}.`);
  }
  runtimeBytes = statSync(tempArchive).size;
  runtimeSha256 = await sha256File(tempArchive);

  removeRuntimeOutputs();
  if (runtimeBytes <= MAX_SINGLE_BYTES) {
    renameSync(tempArchive, runtimeArchive);
    parts = ["runtime.7z"];
  } else {
    parts = splitFile(tempArchive, runtimeArchive, PART_BYTES);
    rmSync(tempArchive, { force: true });
  }
  console.log(
    `[ГенШтаб] Runtime: ${(runtimeBytes / 1024 / 1024).toFixed(1)} МиБ, частей: ${parts.length}.`,
  );
}

const python = findBundledPython();
let pythonInfo;
if (python) {
  const pythonBytes = statSync(python.file).size;
  const pythonSha256 = await sha256File(python.file);
  pythonInfo = {
    version: python.version,
    archive: python.archive,
    size: pythonBytes,
    sha256: pythonSha256,
  };
  console.log(
    `[ГенШтаб] Встроенный Python ${python.version}: ${(pythonBytes / 1024 / 1024).toFixed(1)} МиБ.`,
  );
}

const manifest = {
  runtimeId,
  version: packageJson.version,
  archive: "runtime.7z",
  parts,
  size: runtimeBytes,
  sha256: runtimeSha256,
  cacheKey: `${runtimeId}-${runtimeSha256.slice(0, 12)}`,
  ...(pythonInfo ? { python: pythonInfo } : {}),
  generatedAt: new Date().toISOString(),
};

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(
  `[ГенШтаб] Готово: prebuilt/manifest.json (${runtimeId}, частей ${parts.length}).`,
);
