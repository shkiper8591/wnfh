import type {
  DictPointSample,
  FunctionEntry,
  ParamDef,
} from "../../shared/api";

export type FlagValue =
  | { kind: "bool"; value: boolean }
  | { kind: "string"; value: string };

export interface DictPointRow {
  key: string;
  value: string;
}

export type FieldValue = string | FlagValue | DictPointRow[];
export type BuilderValues = Record<string, FieldValue | undefined>;
export type CallFormat = "statement" | "expression";

export interface BuildOptions {
  showAll?: boolean;
  format?: CallFormat;
}

export type BuildResult =
  | {
      ok: true;
      code: string;
      format: CallFormat | "screen";
      errors: Record<string, string>;
    }
  | {
      ok: false;
      error: string;
      errorParam: string;
      errors: Record<string, string>;
    };

interface CodeResult {
  code?: string;
  error?: string;
}

function isBlank(value: FieldValue | undefined): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  );
}

export function pythonString(value: unknown): string {
  return JSON.stringify(String(value ?? "")) ?? '""';
}

function parseNumber(
  raw: unknown,
  param: Pick<ParamDef, "control" | "min" | "max" | "name">,
): CodeResult {
  const label = param.name;
  const text = String(raw ?? "").trim().replace(",", ".");
  if (!text) {
    return { error: `Заполните поле «${label}».` };
  }
  const number = Number(text);
  if (!Number.isFinite(number)) {
    return { error: `Поле «${label}» должно быть числом.` };
  }
  if (
    (param.control === "int" || param.control === "spd_number") &&
    !Number.isInteger(number)
  ) {
    return { error: `Поле «${label}» должно быть целым числом.` };
  }
  if (param.control === "spd_number" && number <= 0) {
    return {
      error: "Скорость печати должна быть положительным целым числом или False.",
    };
  }
  if (param.min !== undefined && number < param.min) {
    return { error: `Поле «${label}» должно быть не меньше ${param.min}.` };
  }
  if (param.max !== undefined && number > param.max) {
    return { error: `Поле «${label}» должно быть не больше ${param.max}.` };
  }
  return { code: String(number) };
}

function scalarText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return undefined;
}

function defaultDictRows(param: ParamDef): DictPointRow[] {
  if (!Array.isArray(param.sample)) return [];
  return param.sample.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const row = item as DictPointSample;
    return [{ key: String(row.key ?? ""), value: String(row.value ?? "") }];
  });
}

function defaultValueFor(param: ParamDef): FieldValue {
  if (param.control === "dict_points") {
    return defaultDictRows(param);
  }
  if (param.control === "flag_value") {
    if (typeof param.default === "boolean") {
      return { kind: "bool", value: param.default };
    }
    return { kind: "string", value: scalarText(param.default) ?? "" };
  }
  if (param.control === "list_expr") {
    return Array.isArray(param.sample)
      ? param.sample.filter((item): item is string => typeof item === "string").join("\n")
      : "";
  }
  if (param.control === "spd_number") {
    if (param.default === false) return "False";
    const value = scalarText(param.default);
    if (value !== undefined) return value;
    return scalarText(param.sample) ?? "False";
  }
  if (param.required) {
    return scalarText(param.sample) ?? "";
  }
  return scalarText(param.default) ?? "";
}

export function initialValues(entry: FunctionEntry): BuilderValues {
  const values: BuilderValues = {};
  for (const param of entry.params ?? []) {
    values[param.name] = defaultValueFor(param);
  }
  return values;
}

function isFlagValue(value: FieldValue | undefined): value is FlagValue {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (value.kind === "bool" || value.kind === "string")
  );
}

function isDictRows(value: FieldValue | undefined): value is DictPointRow[] {
  return Array.isArray(value);
}

function isDefaultValue(param: ParamDef, value: FieldValue | undefined): boolean {
  if (param.control === "flag_value") {
    if (!isFlagValue(value)) return false;
    if (typeof param.default === "boolean") {
      return value.kind === "bool" && value.value === param.default;
    }
    return (
      value.kind === "string" &&
      value.value === (scalarText(param.default) ?? "")
    );
  }
  if (param.control === "spd_number") {
    if (param.default === false) {
      return String(value ?? "").trim().toLowerCase() === "false";
    }
    const number = Number(String(value ?? "").replace(",", "."));
    return (
      Number.isFinite(number) &&
      param.default !== null &&
      param.default !== undefined &&
      number === Number(param.default)
    );
  }
  if (
    param.control === "number" ||
    param.control === "float" ||
    param.control === "int"
  ) {
    if (isBlank(value)) return false;
    const number = Number(String(value).replace(",", "."));
    return (
      Number.isFinite(number) &&
      param.default !== null &&
      param.default !== undefined &&
      number === Number(param.default)
    );
  }
  if (param.default === null || param.default === undefined) {
    return isBlank(value);
  }
  return String(value ?? "") === String(param.default);
}

function valueToCode(param: ParamDef, value: FieldValue | undefined): CodeResult {
  const control = param.control ?? "string";
  const label = `«${param.name}»`;

  if (control === "string" || control === "text_opt" || control === "enum_string") {
    const text = typeof value === "string" ? value : scalarText(value) ?? "";
    if (isBlank(text)) {
      return { error: `Заполните обязательное поле ${label}.` };
    }
    return { code: pythonString(text) };
  }
  if (control === "number" || control === "float" || control === "int") {
    return parseNumber(value, param);
  }
  if (control === "enum_raw" || control === "transition") {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) return { error: `Заполните поле ${label}.` };
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(text)) {
      return {
        error: `Поле ${label} ожидает идентификатор без кавычек, например nvl или dissolve.`,
      };
    }
    return { code: text };
  }
  if (control === "spd_number") {
    const text = typeof value === "string" ? value.trim() : "";
    if (/^false$/i.test(text)) return { code: "False" };
    return parseNumber(text, param);
  }
  if (control === "flag_value") {
    if (!isFlagValue(value)) {
      return { error: "Выберите значение флага." };
    }
    if (value.kind === "bool") return { code: value.value ? "True" : "False" };
    return { code: pythonString(value.value) };
  }
  if (control === "list_expr") {
    const lines = (typeof value === "string" ? value : "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) {
      return {
        error: "Добавьте хотя бы один элемент списка — по одному выражению на строку.",
      };
    }
    return { code: `[${lines.join(", ")}]` };
  }
  if (control === "dict_points") {
    const rows = isDictRows(value) ? value : [];
    if (!rows.length) {
      return { error: "Добавьте хотя бы одну пару «тег — очки»." };
    }
    const seen = new Set<string>();
    const parts: string[] = [];
    for (const [index, row] of rows.entries()) {
      const key = String(row?.key ?? "").trim();
      if (!key) {
        return {
          error: `У строки ${index + 1} не выбран тег персонажа.`,
        };
      }
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
        return { error: `Тег «${key}» выглядит недопустимо.` };
      }
      if (seen.has(key)) {
        return {
          error: `Тег «${key}» повторяется. Оставьте одну строку на персонажа.`,
        };
      }
      seen.add(key);
      const numberResult = parseNumber(row?.value, {
        name: `очки для ${key}`,
        control: "number",
      });
      if (numberResult.error) return numberResult;
      parts.push(`${pythonString(key)}: ${numberResult.code}`);
    }
    return { code: `{${parts.join(", ")}}` };
  }
  return { error: `Неизвестный тип поля ${label}.` };
}

export function buildCall(
  entry: FunctionEntry,
  values: BuilderValues | undefined,
  options: BuildOptions = {},
): BuildResult {
  const state = values ?? {};
  const showAll = Boolean(options.showAll);
  const requestedFormat =
    options.format ??
    (entry.format === "expression" ? "expression" : "statement");
  const params = entry.params ?? [];
  const positional: string[] = [];
  const named: string[] = [];
  const errors: Record<string, string> = {};
  let firstError: string | null = null;
  let firstErrorParam: string | null = null;

  function rememberError(name: string, message: string): void {
    errors[name] = message;
    if (!firstError) {
      firstError = message;
      firstErrorParam = name;
    }
  }

  for (const param of params) {
    const value = state[param.name];
    if (param.required) {
      const result = valueToCode(param, value);
      if (result.error) {
        rememberError(param.name, result.error);
      } else if (result.code) {
        positional.push(result.code);
      }
      continue;
    }

    // Пустое необязательное поле означает «не передавать параметр».
    if (isBlank(value)) continue;
    if (!showAll && isDefaultValue(param, value)) continue;
    const result = valueToCode(param, value);
    if (result.error) {
      rememberError(param.name, result.error);
    } else if (result.code) {
      named.push(`${param.name}=${result.code}`);
    }
  }

  if (firstError !== null) {
    return {
      ok: false,
      error: firstError,
      errorParam: firstErrorParam ?? "",
      errors,
    };
  }

  const args = [...positional, ...named].join(", ");
  const callName = entry.call_name || entry.qualified || entry.title;
  const format: CallFormat | "screen" =
    entry.kind === "screen"
      ? "screen"
      : entry.format === "expression" && requestedFormat === "expression"
        ? "expression"
        : "statement";
  const code =
    format === "screen"
      ? `call screen ${callName}(${args})`
      : `${format === "statement" ? "$ " : ""}${callName}(${args})`;

  return { ok: true, code, format, errors: {} };
}
