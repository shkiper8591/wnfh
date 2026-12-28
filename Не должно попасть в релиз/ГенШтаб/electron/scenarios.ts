import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
  type Dirent,
  type Stats,
} from "node:fs";
import path from "node:path";
import { TextDecoder } from "node:util";
import type {
  ScenarioEol,
  ScenarioFilePayload,
  ScenarioSaveRequest,
  ScenarioSaveResult,
  ScenarioSymbol,
  ScenarioTreeEntry,
  ScenarioWord,
} from "../shared/api";
import { extractScenarioSymbols } from "../shared/scenarioSymbols";
import {
  extractScenarioWords,
  mergeScenarioWords,
} from "../shared/scenarioWords";

const MAX_FILE_BYTES = 16 * 1024 * 1024;
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function scenarioRoot(modDir: string): string {
  const root = path.resolve(modDir, "scripts");
  if (!existsSync(root)) {
    throw new Error(`Папка сценариев не найдена: ${root}`);
  }
  const real = realpathSync(root);
  if (!statSync(real).isDirectory()) {
    throw new Error(`Путь сценариев не является папкой: ${root}`);
  }
  return real;
}

function normalizeRelativePath(input: string): string {
  if (typeof input !== "string") throw new Error("Ожидается путь к сценарию.");
  const raw = input.trim().replace(/\\/g, "/");
  if (!raw) throw new Error("Не указан путь к сценарию.");
  if (raw.includes("\0")) throw new Error("Некорректный путь к сценарию.");
  if (raw.startsWith("/") || /^[a-zA-Z]:/.test(raw)) {
    throw new Error("Путь к сценарию должен быть относительным.");
  }
  const parts = raw.replace(/^\.\//, "").split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Путь выходит за пределы папки scripts.");
  }
  const normalized = parts.join("/");
  if (path.posix.extname(normalized).toLowerCase() !== ".rpy") {
    throw new Error("Редактор работает только с файлами .rpy.");
  }
  return normalized;
}

function resolveScenarioFile(
  root: string,
  input: string,
): { relativePath: string; absolutePath: string; stat: Stats } {
  const relativePath = normalizeRelativePath(input);
  const absolutePath = path.resolve(root, ...relativePath.split("/"));
  const relativeToRoot = path.relative(root, absolutePath);
  if (
    !relativeToRoot ||
    relativeToRoot.startsWith("..") ||
    path.isAbsolute(relativeToRoot)
  ) {
    throw new Error("Путь выходит за пределы папки scripts.");
  }

  let info: Stats;
  try {
    info = lstatSync(absolutePath);
  } catch {
    throw new Error(`Сценарий не найден: ${relativePath}`);
  }
  if (info.isSymbolicLink() || !info.isFile()) {
    throw new Error("Сценарий должен быть обычным файлом .rpy.");
  }

  const real = realpathSync(absolutePath);
  const realRelative = path.relative(root, real);
  if (realRelative.startsWith("..") || path.isAbsolute(realRelative)) {
    throw new Error("Путь выходит за пределы папки scripts.");
  }
  return { relativePath, absolutePath: real, stat: statSync(real) };
}

function compareNames(left: string, right: string): number {
  return left.localeCompare(right, "ru", {
    numeric: true,
    sensitivity: "base",
  });
}

function walkDirectory(
  absoluteDir: string,
  relativeDir: string,
): ScenarioTreeEntry[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(absoluteDir, { withFileTypes: true });
  } catch {
    return [];
  }
  entries = entries
    .filter((entry) => !entry.name.startsWith(".") && !entry.isSymbolicLink())
    .sort((left, right) => {
      if (left.isDirectory() !== right.isDirectory()) {
        return left.isDirectory() ? -1 : 1;
      }
      return compareNames(left.name, right.name);
    });

  const result: ScenarioTreeEntry[] = [];
  for (const entry of entries) {
    const relativePath = relativeDir
      ? `${relativeDir}/${entry.name}`
      : entry.name;
    const absolutePath = path.join(absoluteDir, entry.name);
    if (entry.isDirectory()) {
      const children = walkDirectory(absolutePath, relativePath);
      if (children.length > 0) {
        result.push({
          type: "directory",
          name: entry.name,
          path: relativePath,
          children,
        });
      }
    } else if (
      entry.isFile() &&
      path.posix.extname(entry.name).toLowerCase() === ".rpy"
    ) {
      result.push({ type: "file", name: entry.name, path: relativePath });
    }
  }
  return result;
}

export function listScenarioTree(modDir: string): ScenarioTreeEntry[] {
  const root = scenarioRoot(modDir);
  return walkDirectory(root, "");
}

function collectTreeFiles(
  entries: ScenarioTreeEntry[],
  result: ScenarioTreeEntry[] = [],
): ScenarioTreeEntry[] {
  for (const entry of entries) {
    if (entry.type === "file") {
      result.push(entry);
    } else if (entry.children) {
      collectTreeFiles(entry.children, result);
    }
  }
  return result;
}

/**
 * Собирает объявления функций, меток, экранов, трансформов и классов
 * из всех .rpy, чтобы редактор предлагал их в автодополнении.
 * Повреждённые и слишком большие файлы пропускаются по одному.
 */
export function listScenarioSymbols(modDir: string): ScenarioSymbol[] {
  const root = scenarioRoot(modDir);
  const files = collectTreeFiles(walkDirectory(root, ""));
  const symbols: ScenarioSymbol[] = [];
  for (const file of files) {
    const absolutePath = path.resolve(root, ...file.path.split("/"));
    try {
      const buffer = readFileSync(absolutePath);
      if (buffer.length > MAX_FILE_BYTES) continue;
      const content = UTF8_DECODER.decode(buffer)
        .replace(/^\ufeff/, "")
        .replace(/\r\n?/g, "\n");
      symbols.push(...extractScenarioSymbols(file.path, content));
    } catch {
      // Один проблемный файл не должен лишать редактор всех подсказок.
    }
  }
  return symbols;
}

/** Словарь всех идентификаторов из сценариев для словарного автодополнения. */
export function listScenarioWords(modDir: string): ScenarioWord[] {
  const root = scenarioRoot(modDir);
  const files = collectTreeFiles(walkDirectory(root, ""));
  const extracted: ScenarioWord[] = [];
  for (const file of files) {
    const absolutePath = path.resolve(root, ...file.path.split("/"));
    try {
      const buffer = readFileSync(absolutePath);
      if (buffer.length > MAX_FILE_BYTES) continue;
      const content = UTF8_DECODER.decode(buffer)
        .replace(/^\ufeff/, "")
        .replace(/\r\n?/g, "\n");
      extracted.push(...extractScenarioWords(file.path, content));
    } catch {
      // Один проблемный файл не должен ломать словарь остальных сценариев.
    }
  }
  return mergeScenarioWords(extracted).sort((left, right) =>
    left.word.localeCompare(right.word, "en"),
  );
}

export function readScenarioFile(
  modDir: string,
  relativePath: string,
): ScenarioFilePayload {
  const root = scenarioRoot(modDir);
  const resolved = resolveScenarioFile(root, relativePath);
  if (resolved.stat.size > MAX_FILE_BYTES) {
    throw new Error(
      `Сценарий больше ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} МБ и не будет открыт в редакторе.`,
    );
  }

  let content: string;
  try {
    content = UTF8_DECODER.decode(readFileSync(resolved.absolutePath));
  } catch {
    throw new Error(
      `Файл ${resolved.relativePath} не удалось прочитать как UTF-8.`,
    );
  }
  const bom = content.charCodeAt(0) === 0xfeff;
  if (bom) content = content.slice(1);

  const crlfCount = (content.match(/\r\n/g) ?? []).length;
  const lfCount = (content.match(/(?<!\r)\n/g) ?? []).length;
  const eol: ScenarioEol =
    crlfCount > 0 && crlfCount >= lfCount ? "crlf" : "lf";
  const normalized = content.replace(/\r\n?/g, "\n");

  return {
    path: resolved.relativePath,
    name: path.posix.basename(resolved.relativePath),
    content: normalized,
    eol,
    bom,
    size: resolved.stat.size,
    modified_at: Math.trunc(resolved.stat.mtimeMs),
  };
}

function validateSaveRequest(value: unknown): ScenarioSaveRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Ожидается запрос на сохранение сценария.");
  }
  const request = value as Partial<ScenarioSaveRequest>;
  if (typeof request.path !== "string") {
    throw new Error("Не указан путь к сценарию.");
  }
  if (typeof request.content !== "string") {
    throw new Error("Ожидается текст сценария.");
  }
  if (request.eol !== "lf" && request.eol !== "crlf") {
    throw new Error("Неизвестный формат переводов строк.");
  }
  if (typeof request.bom !== "boolean") {
    throw new Error("Ожидается признак BOM.");
  }
  if (
    request.expected_modified_at !== null &&
    (typeof request.expected_modified_at !== "number" ||
      !Number.isFinite(request.expected_modified_at))
  ) {
    throw new Error("Некорректная версия файла.");
  }
  return request as ScenarioSaveRequest;
}

export function saveScenarioFile(
  modDir: string,
  requestValue: ScenarioSaveRequest | unknown,
): ScenarioSaveResult {
  const request = validateSaveRequest(requestValue);
  const root = scenarioRoot(modDir);
  const resolved = resolveScenarioFile(root, request.path);
  const currentModifiedAt = Math.trunc(resolved.stat.mtimeMs);

  if (
    request.expected_modified_at !== null &&
    currentModifiedAt !== request.expected_modified_at
  ) {
    return {
      status: "conflict",
      path: resolved.relativePath,
      size: resolved.stat.size,
      modified_at: currentModifiedAt,
    };
  }

  const normalized = request.content.replace(/\r\n?/g, "\n");
  const body =
    request.eol === "crlf" ? normalized.replace(/\n/g, "\r\n") : normalized;
  const text = `${request.bom ? "\ufeff" : ""}${body}`;
  const buffer = Buffer.from(text, "utf8");
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error(
      `Сценарий больше ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} МБ и не будет сохранён.`,
    );
  }

  writeFileSync(resolved.absolutePath, buffer);
  const next = statSync(resolved.absolutePath);
  return {
    status: "saved",
    path: resolved.relativePath,
    size: next.size,
    modified_at: Math.trunc(next.mtimeMs),
  };
}
