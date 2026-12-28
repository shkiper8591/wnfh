import type {
  ScenarioSymbol,
  ScenarioSymbolKind,
  ScenarioSymbolParam,
} from "./api";

const DECLARATION =
  /^(\s*)(def|class|label|screen|transform)\s+([A-Za-z_][A-Za-z0-9_.]*)\b(.*)$/;

const KEYWORD_KIND: Record<string, ScenarioSymbolKind> = {
  def: "function",
  class: "class",
  label: "label",
  screen: "screen",
  transform: "transform",
};

function extractParens(
  lines: string[],
  lineIndex: number,
  openIndex: number,
): string | null {
  let raw = "";
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;

  for (let index = lineIndex; index < lines.length; index += 1) {
    const text = lines[index];
    const start = index === lineIndex ? openIndex : 0;
    for (let cursor = start; cursor < text.length; cursor += 1) {
      const char = text[cursor];
      if (quote) {
        raw += char;
        if (escaped) {
          escaped = false;
        } else if (char === "\\") {
          escaped = true;
        } else if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        raw += char;
        continue;
      }
      if (char === "(") {
        depth += 1;
        if (depth > 1) raw += char;
        continue;
      }
      if (char === ")") {
        depth -= 1;
        if (depth === 0) return raw;
        raw += char;
        continue;
      }
      if (depth > 0) raw += char;
    }
    if (depth > 0) raw += " ";
  }
  return depth > 0 ? raw : null;
}

function splitParameters(raw: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  let start = 0;

  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") {
      depth += 1;
      continue;
    }
    if (char === ")" || char === "]" || char === "}") {
      depth -= 1;
      continue;
    }
    if (char === "," && depth === 0) {
      result.push(raw.slice(start, index));
      start = index + 1;
    }
  }
  result.push(raw.slice(start));
  return result;
}

function parseParameter(part: string): ScenarioSymbolParam | null {
  const trimmed = part.trim();
  if (!trimmed || trimmed === "*" || trimmed === "/") return null;
  const namePart = trimmed.split("=")[0].trim().replace(/^\*+/, "");
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(namePart)) return null;
  if (namePart === "self" || namePart === "cls") return null;
  return { name: namePart, optional: trimmed.includes("=") };
}

function tripleQuoteDelta(line: string, delimiter: string): number {
  return line.split(delimiter).length - 1;
}

/**
 * Извлекает объявления из текста .rpy без запуска Ren'Py/Python.
 * Сканер рассчитан на обычные объявления верхнего уровня и внутри блоков;
 * содержимое тройных строк пропускается.
 */
export function extractScenarioSymbols(
  file: string,
  content: string,
): ScenarioSymbol[] {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const symbols: ScenarioSymbol[] = [];
  let triple: string | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trimStart();

    if (triple) {
      if (tripleQuoteDelta(line, triple) % 2 === 1) triple = null;
      continue;
    }

    if (!trimmed.startsWith("#")) {
      let opened: string | null = null;
      for (const delimiter of ['"""', "'''"]) {
        if (tripleQuoteDelta(line, delimiter) % 2 === 1) {
          opened = delimiter;
          break;
        }
      }
      if (opened) {
        triple = opened;
        continue;
      }
    }

    const match = DECLARATION.exec(line);
    if (!match) continue;
    const keyword = match[2];
    const name = match[3];
    const kind = KEYWORD_KIND[keyword];
    if (!kind) continue;
    if (kind === "function" && name.startsWith("__") && name.endsWith("__")) {
      continue;
    }

    const tailStart = line.length - match[4].length;
    const openIndex = line.indexOf("(", tailStart);
    const rawParams =
      openIndex >= 0 ? extractParens(lines, index, openIndex) : null;
    const params =
      rawParams !== null
        ? splitParameters(rawParams)
            .map(parseParameter)
            .filter((param): param is ScenarioSymbolParam => param !== null)
        : [];
    const compactParams =
      rawParams !== null ? rawParams.replace(/\s+/g, " ").trim() : null;
    const signature = `${keyword} ${name}${
      compactParams !== null ? `(${compactParams})` : ""
    }`;

    symbols.push({
      name,
      kind,
      file,
      line: index + 1,
      params,
      signature,
    });
  }

  return symbols;
}
