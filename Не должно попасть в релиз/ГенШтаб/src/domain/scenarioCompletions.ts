import {
  snippetCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
  type CompletionSection,
} from "@codemirror/autocomplete";
import type { EditorState } from "@codemirror/state";
import type {
  FunctionEntry,
  ScenarioSymbol,
  ScenarioSymbolKind,
  ScenarioWord,
} from "../../shared/api";
import {
  RENPY_BUILTINS,
  RENPY_KEYWORDS,
} from "../components/editor/renpyVocabulary";

export interface ScenarioCompletionOptions {
  functions: FunctionEntry[];
  symbols: ScenarioSymbol[];
  words: ScenarioWord[];
}

export type StatementPrefix = "script" | "dollar" | "expression";

const FUNCTIONS_SECTION: CompletionSection = {
  name: "Функции мода",
  rank: 1,
};
const RENPY_SECTION: CompletionSection = { name: "Ren’Py", rank: 2 };
const PYTHON_SECTION: CompletionSection = { name: "Python", rank: 3 };
const SYMBOLS_SECTION: CompletionSection = {
  name: "Из сценариев",
  rank: 4,
};
const WORDS_SECTION: CompletionSection = {
  name: "Слова из текста",
  rank: 5,
};

const SNIPPET_END = "${0}";

interface CommandDefinition {
  label: string;
  detail: string;
  template?: string;
}

const COMMAND_DEFINITIONS: CommandDefinition[] = [
  {
    label: "label",
    detail: "объявить метку сценария",
    template: "label ${1:name}:\n\t${0}",
  },
  {
    label: "menu",
    detail: "меню выбора",
    template: 'menu:\n\t"${1:choice}":\n\t\t${0}',
  },
  {
    label: "scene",
    detail: "сменить фон или сцену",
    template: "scene ${1:image}${0}",
  },
  {
    label: "show",
    detail: "показать изображение или спрайт",
    template: "show ${1:image}${0}",
  },
  {
    label: "hide",
    detail: "скрыть изображение или спрайт",
    template: "hide ${1:image}${0}",
  },
  {
    label: "jump",
    detail: "перейти к другой метке",
    template: "jump ${1:label}${0}",
  },
  {
    label: "call",
    detail: "вызвать метку или экран",
    template: "call ${1:label}${0}",
  },
  {
    label: "return",
    detail: "вернуться из метки или экрана",
    template: "return",
  },
  {
    label: "python",
    detail: "блок Python",
    template: "python:\n\t${0}",
  },
  {
    label: "init",
    detail: "блок инициализации",
    template: "init ${1:0}:\n\t${0}",
  },
  {
    label: "define",
    detail: "определить переменную",
    template: "define ${1:name} = ${2:value}${0}",
  },
  {
    label: "default",
    detail: "значение переменной по умолчанию",
    template: "default ${1:name} = ${2:value}${0}",
  },
  {
    label: "transform",
    detail: "объявить трансформ",
    template: "transform ${1:name}:\n\t${0}",
  },
  {
    label: "screen",
    detail: "объявить экран",
    template: "screen ${1:name}:\n\t${0}",
  },
  {
    label: "style",
    detail: "описать стиль",
    template: "style ${1:name}:\n\t${0}",
  },
  {
    label: "image",
    detail: "объявить изображение",
    template: "image ${1:name} = ${2:expression}${0}",
  },
  {
    label: "layeredimage",
    detail: "объявить многослойное изображение",
    template: "layeredimage ${1:name}:\n\t${0}",
  },
  {
    label: "play",
    detail: "запустить музыку или звук",
    template: 'play ${1:music} "${2:file}"${0}',
  },
  {
    label: "stop",
    detail: "остановить канал",
    template: "stop ${1:music}${0}",
  },
  {
    label: "queue",
    detail: "добавить файл в очередь канала",
    template: 'queue ${1:music} "${2:file}"${0}',
  },
  {
    label: "pause",
    detail: "пауза",
    template: "pause ${1:1.0}${0}",
  },
  {
    label: "window",
    detail: "показать или скрыть окно диалога",
    template: "window ${1:show}${0}",
  },
  {
    label: "with",
    detail: "переход между кадрами",
    template: "with ${1:dissolve}${0}",
  },
  {
    label: "voice",
    detail: "озвучка реплики",
    template: 'voice "${1:file}"${0}',
  },
  {
    label: "nvl",
    detail: "управление NVL-режимом",
    template: "nvl ${1:clear}${0}",
  },
  {
    label: "centered",
    detail: "текст по центру экрана",
    template: 'centered "${1:text}"${0}',
  },
  {
    label: "extend",
    detail: "продолжить предыдущую реплику",
    template: 'extend "${1:text}"${0}',
  },
  {
    label: "camera",
    detail: "управление камерой",
    template: "camera ${1:name}${0}",
  },
  {
    label: "translate",
    detail: "блок перевода",
    template: "translate ${1:language} ${2:label}:\n\t${0}",
  },
  {
    label: "testcase",
    detail: "тестовый сценарий",
    template: "testcase ${1:name}:\n\t${0}",
  },
];

export const RENPY_COMMAND_TEMPLATES: Readonly<Record<string, string>> =
  Object.fromEntries(
    COMMAND_DEFINITIONS.filter(
      (definition): definition is CommandDefinition & { template: string } =>
        Boolean(definition.template),
    ).map((definition) => [definition.label, definition.template]),
  );

const COMMAND_COMPLETIONS: Completion[] = (() => {
  const byLabel = new Map(
    COMMAND_DEFINITIONS.map((definition) => [definition.label, definition]),
  );
  const result: Completion[] = [];
  const labels = new Set<string>();

  for (const definition of COMMAND_DEFINITIONS) {
    if (definition.template) {
      result.push(
        snippetCompletion(definition.template, {
          label: definition.label,
          detail: definition.detail,
          info: `Ren’Py: ${definition.detail}.`,
          type: "keyword",
          section: RENPY_SECTION,
          boost: 24,
        }),
      );
    } else {
      result.push({
        label: definition.label,
        detail: definition.detail,
        type: "keyword",
        section: RENPY_SECTION,
        boost: 24,
      });
    }
    labels.add(definition.label);
  }
  for (const keyword of RENPY_KEYWORDS) {
    if (labels.has(keyword)) continue;
    labels.add(keyword);
    result.push({
      label: keyword,
      detail: "ключевое слово Ren’Py",
      info: "Ключевое слово языка сценариев Ren’Py.",
      type: "keyword",
      section: RENPY_SECTION,
      boost: 18,
    });
  }
  for (const builtin of RENPY_BUILTINS) {
    if (byLabel.has(builtin) || labels.has(builtin)) continue;
    const namespace = !/^[A-Z]/.test(builtin);
    result.push({
      label: builtin,
      detail: namespace ? "объект Ren’Py" : "API Ren’Py",
      info: namespace
        ? `Встроенный объект Ren’Py ${builtin}.`
        : `Встроенный класс или действие Ren’Py ${builtin}.`,
      type: namespace ? "namespace" : "class",
      section: RENPY_SECTION,
      boost: 12,
    });
  }
  return result;
})();

const PYTHON_KEYWORDS = [
  "and",
  "as",
  "assert",
  "break",
  "class",
  "continue",
  "def",
  "del",
  "elif",
  "else",
  "except",
  "exec",
  "finally",
  "for",
  "from",
  "global",
  "if",
  "import",
  "in",
  "is",
  "lambda",
  "nonlocal",
  "not",
  "or",
  "pass",
  "print",
  "raise",
  "return",
  "try",
  "while",
  "with",
  "yield",
  "True",
  "False",
  "None",
];

const PYTHON_BUILTINS = [
  "abs",
  "all",
  "any",
  "basestring",
  "bool",
  "dict",
  "enumerate",
  "file",
  "float",
  "format",
  "getattr",
  "hasattr",
  "int",
  "isinstance",
  "len",
  "list",
  "long",
  "map",
  "max",
  "min",
  "object",
  "open",
  "range",
  "raw_input",
  "reduce",
  "repr",
  "reversed",
  "round",
  "set",
  "setattr",
  "sorted",
  "str",
  "sum",
  "super",
  "tuple",
  "type",
  "unicode",
  "xrange",
  "zip",
];

const PYTHON_COMPLETIONS: Completion[] = (() => {
  const existing = new Set(COMMAND_COMPLETIONS.map((option) => option.label));
  const result: Completion[] = [];
  for (const keyword of PYTHON_KEYWORDS) {
    if (existing.has(keyword)) continue;
    existing.add(keyword);
    result.push({
      label: keyword,
      detail: "Python",
      info: "Ключевое слово Python.",
      type: "keyword",
      section: PYTHON_SECTION,
      boost: 10,
    });
  }
  for (const builtin of PYTHON_BUILTINS) {
    if (existing.has(builtin)) continue;
    existing.add(builtin);
    result.push({
      label: builtin,
      detail: "встроенная функция Python",
      info: `Встроенная функция Python ${builtin}.`,
      type: "function",
      section: PYTHON_SECTION,
      boost: 6,
    });
  }
  return result;
})();

function indentWidth(text: string): number {
  let width = 0;
  for (const char of text) width += char === "\t" ? 4 : 1;
  return width;
}

function enclosingLines(state: EditorState, from: number): string[] {
  const current = state.doc.lineAt(from);
  const lineText = state.doc.sliceString(current.from, from);
  let threshold = indentWidth(/^[ \t]*/.exec(lineText)?.[0] ?? "");
  const result: string[] = [];

  for (let number = current.number - 1; number >= 1 && threshold > 0; number -= 1) {
    const text = state.doc.line(number).text;
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const indent = indentWidth(/^[ \t]*/.exec(text)?.[0] ?? "");
    if (indent < threshold) {
      result.push(trimmed);
      threshold = indent;
    }
  }
  return result;
}

/**
 * Определяет, нужен ли перед вызовом функции префикс «$ »:
 * в начале оператора Ren'Py — да, внутри Python/screen/transform или
 * после уже написанного кода — нет.
 */
export function statementPrefix(
  state: EditorState,
  from: number,
): StatementPrefix {
  const line = state.doc.lineAt(from);
  const before = state.doc.sliceString(line.from, from);
  if (/\$\s*$/.test(before)) return "dollar";
  if (!/^\s*$/.test(before)) return "expression";

  const ancestors = enclosingLines(state, from);
  const codeBlock =
    /^(?:python\b|def\b|class\b|screen\b|transform\b|style\b|layeredimage\b|init\b.*\bpython\b)/;
  if (ancestors.some((text) => codeBlock.test(text))) return "expression";
  return "script";
}

function placeholderList(params: { name: string }[]): string {
  return params
    .map((param, index) => `\${${index + 1}:${param.name}}`)
    .join(", ");
}

/** Шаблон сниппета для документированной функции мода. */
export function functionSnippet(
  entry: FunctionEntry,
  prefix: StatementPrefix,
): string {
  const required = (entry.params ?? []).filter((param) => param.required);
  const args = required.length > 0 ? `(${placeholderList(required)})` : "()";
  const callName = entry.call_name || entry.qualified || entry.title;

  if (entry.kind === "screen" || entry.format === "screen") {
    return `call screen ${callName}${args}${SNIPPET_END}`;
  }
  if (entry.format === "expression") {
    return `${callName}${args}${SNIPPET_END}`;
  }
  return `${prefix === "script" ? "$ " : ""}${callName}${args}${SNIPPET_END}`;
}

/** Шаблон сниппета для объявления, найденного в .rpy. */
export function symbolSnippet(
  symbol: ScenarioSymbol,
  prefix: StatementPrefix,
): string | undefined {
  if (symbol.kind === "class") return undefined;
  const required = symbol.params.filter((param) => !param.optional);
  const needsCall = symbol.kind === "function" || required.length > 0;
  if (!needsCall) return undefined;
  const args = required.length > 0 ? `(${placeholderList(required)})` : "()";
  const scriptPrefix = symbol.kind === "function" && prefix === "script" ? "$ " : "";
  return `${scriptPrefix}${symbol.name}${args}${SNIPPET_END}`;
}

function plainText(text: string): string {
  return text.replace(/`([^`]*)`/g, "$1");
}

function shortSourcePath(sourcePath: string): string {
  const normalized = sourcePath.replace(/\\/g, "/");
  const marker = "scripts/";
  const index = normalized.lastIndexOf(marker);
  return index >= 0 ? normalized.slice(index) : normalized;
}

function functionSignatureTail(entry: FunctionEntry): string {
  if (entry.kind === "screen") return entry.signature;
  const callName = entry.call_name || entry.qualified || entry.title;
  const index = entry.signature.indexOf(callName);
  const tail =
    index >= 0
      ? entry.signature.slice(index + callName.length)
      : entry.signature;
  return tail || "функция";
}

function functionInfo(entry: FunctionEntry): string {
  const lines: string[] = [entry.signature, "", plainText(entry.summary)];
  if (entry.description) {
    lines.push("", plainText(entry.description));
  }
  if ((entry.params ?? []).length > 0) {
    lines.push("", "Параметры:");
    for (const param of entry.params ?? []) {
      lines.push(
        `• ${param.name}${param.required ? "" : " (необязательно)"} — ${param.type_label}: ${plainText(param.description)}`,
      );
    }
  }
  if (entry.examples?.[0]?.code) {
    lines.push("", `Пример: ${entry.examples[0].code}`);
  }
  lines.push(
    "",
    `Источник: ${shortSourcePath(entry.source.path)}:${entry.source.line}`,
  );
  return lines.join("\n");
}

const SYMBOL_KIND_LABELS: Record<ScenarioSymbolKind, string> = {
  function: "Python-функция",
  class: "Python-класс",
  label: "метка Ren’Py",
  screen: "экран Ren’Py",
  transform: "трансформ Ren’Py",
};

function symbolSignatureTail(symbol: ScenarioSymbol): string {
  const index = symbol.signature.indexOf("(");
  const tail = index >= 0 ? symbol.signature.slice(index) : "";
  switch (symbol.kind) {
    case "function":
      return `def${tail}`;
    case "label":
      return `label${tail}`;
    case "screen":
      return `screen${tail}`;
    case "transform":
      return `transform${tail}`;
    case "class":
      return "class";
  }
}

function symbolCompletion(
  symbol: ScenarioSymbol,
  prefix: StatementPrefix,
): Completion {
  const template = symbolSnippet(symbol, prefix);
  const common: Omit<Completion, "apply"> = {
    label: symbol.name,
    detail: symbolSignatureTail(symbol),
    info: `${symbol.signature}\n\n${SYMBOL_KIND_LABELS[symbol.kind]}\nФайл: scripts/${symbol.file}:${symbol.line}`,
    type: symbol.kind === "function" ? "function" : symbol.kind,
    section: SYMBOLS_SECTION,
    boost: 4,
  };
  return template
    ? snippetCompletion(template, common)
    : { ...common };
}

function functionCompletion(
  entry: FunctionEntry,
  prefix: StatementPrefix,
): Completion {
  return snippetCompletion(functionSnippet(entry, prefix), {
    label: entry.call_name || entry.qualified || entry.title,
    detail: functionSignatureTail(entry),
    info: functionInfo(entry),
    type: entry.kind === "screen" ? "screen" : "function",
    section: FUNCTIONS_SECTION,
    boost: 40,
  });
}

function isInsideStringOrComment(state: EditorState, pos: number): boolean {
  const line = state.doc.lineAt(pos);
  const text = state.doc.sliceString(line.from, pos);
  let quote: string | null = null;
  let escaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (quote.length === 3) {
        if (text.startsWith(quote, index)) {
          index += 2;
          quote = null;
        }
        continue;
      }
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === "#") return true;
    if (char === '"' || char === "'") {
      const triple = text.startsWith(char.repeat(3), index);
      quote = triple ? char.repeat(3) : char;
      if (triple) index += 2;
    }
  }
  return quote !== null;
}

function wordCompletion(entry: ScenarioWord): Completion {
  return {
    label: entry.word,
    detail: `×${entry.count}`,
    info: `Слово из текста сценариев.\nВхождений: ${entry.count}.\nПервое вхождение: scripts/${entry.file}:${entry.line}`,
    type: "text",
    section: WORDS_SECTION,
    boost: 2,
  };
}

export function getScenarioCompletions(
  context: CompletionContext,
  options: ScenarioCompletionOptions,
): CompletionResult | null {
  const matched = context.matchBefore(/[A-Za-z_][A-Za-z0-9_.]*/);
  if (!matched) {
    if (!context.explicit) return null;
  } else if (!context.explicit && matched.text.length < 2) {
    return null;
  }
  if (
    !context.explicit &&
    isInsideStringOrComment(context.state, context.pos)
  ) {
    return null;
  }

  const from = matched ? matched.from : context.pos;
  const query = matched?.text ?? "";
  const queryLower = query.toLowerCase();
  const prefix = statementPrefix(context.state, from);
  const completions: Completion[] = [];
  const usedLabels = new Set<string>();

  for (const entry of options.functions) {
    const label = entry.call_name || entry.qualified || entry.title;
    if (!label) continue;
    usedLabels.add(label);
    completions.push(functionCompletion(entry, prefix));
  }

  for (const option of [...COMMAND_COMPLETIONS, ...PYTHON_COMPLETIONS]) {
    usedLabels.add(option.label);
    completions.push(option);
  }

  const symbolByName = new Map<string, ScenarioSymbol>();
  for (const symbol of options.symbols) {
    const key = `${symbol.kind}:${symbol.name}`;
    symbolByName.set(key, symbol);
  }
  for (const symbol of symbolByName.values()) {
    if (usedLabels.has(symbol.name)) continue;
    usedLabels.add(symbol.name);
    completions.push(symbolCompletion(symbol, prefix));
  }

  const wordByName = new Map<string, ScenarioWord>();
  for (const word of options.words) wordByName.set(word.word, word);
  let wordCandidates = [...wordByName.values()].filter(
    (entry) => !usedLabels.has(entry.word),
  );
  if (queryLower) {
    wordCandidates = wordCandidates.filter((entry) =>
      entry.word.toLowerCase().startsWith(queryLower),
    );
  }
  wordCandidates = wordCandidates
    .sort(
      (left, right) =>
        right.count - left.count ||
        left.word.localeCompare(right.word, "en"),
    )
    .slice(0, queryLower ? 300 : 200);
  for (const word of wordCandidates) {
    completions.push(wordCompletion(word));
  }

  return {
    from,
    options: completions,
  };
}

export function createScenarioCompletionSource(
  getOptions: () => ScenarioCompletionOptions,
): CompletionSource {
  return (context) => getScenarioCompletions(context, getOptions());
}
