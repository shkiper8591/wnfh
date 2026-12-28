import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CompletionContext } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import type {
  FunctionEntry,
  KnowledgeDocument,
  ScenarioSymbol,
} from "../../shared/api";
import { extractScenarioSymbols } from "../../shared/scenarioSymbols";
import { extractScenarioWords } from "../../shared/scenarioWords";
import {
  createScenarioCompletionSource,
  functionSnippet,
  getScenarioCompletions,
  RENPY_COMMAND_TEMPLATES,
  statementPrefix,
  symbolSnippet,
  type ScenarioCompletionOptions,
} from "./scenarioCompletions";

const knowledge = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL("../../backend/Штаб/data/knowledge.json", import.meta.url),
    ),
    "utf8",
  ),
) as KnowledgeDocument;

const functions = knowledge.entries.filter(
  (entry): entry is FunctionEntry => entry.type === "function",
);

function functionById(id: string): FunctionEntry {
  const found = functions.find((entry) => entry.id === id);
  if (!found) throw new Error(`нет функции ${id}`);
  return found;
}

function complete(
  doc: string,
  pos: number,
  explicit = false,
  options: ScenarioCompletionOptions = {
    functions,
    symbols: [],
    words: [],
  },
) {
  const state = EditorState.create({ doc });
  return getScenarioCompletions(
    new CompletionContext(state, pos, explicit),
    options,
  );
}

function labels(doc: string, pos: number, explicit = false): string[] {
  return complete(doc, pos, explicit)?.options.map((option) => option.label) ?? [];
}

function localSymbols(): ScenarioSymbol[] {
  return extractScenarioSymbols(
    "test/demo.rpy",
    [
      "label genshtab_smoke:",
      "    pass",
      "python:",
      "    def local_helper(alpha, beta=2):",
      "        return alpha + beta",
      '    def wnfh_set_time(time_of_day="day"):',
      "        pass",
      "screen demo_screen(title, size=20):",
      "    pass",
      "transform demo_transform(x=0):",
      "    pass",
      "class Helper(object):",
      "    pass",
    ].join("\n"),
  );
}

describe("автодополнение сценариев Ren'Py", () => {
  it("выбирает префикс $ по контексту сценария или Python-блока", () => {
    const script = EditorState.create({
      doc: "label demo:\n    wnfh_set_time",
    });
    expect(
      statementPrefix(
        script,
        script.doc.toString().lastIndexOf("wnfh_set_time"),
      ),
    ).toBe("script");

    const topLevel = EditorState.create({ doc: "wnfh_set_time" });
    expect(statementPrefix(topLevel, 0)).toBe("script");

    const pythonBlock = EditorState.create({
      doc: "label demo:\n    python:\n        wnfh_set_time",
    });
    expect(
      statementPrefix(
        pythonBlock,
        pythonBlock.doc.toString().lastIndexOf("wnfh_set_time"),
      ),
    ).toBe("expression");

    const screenBlock = EditorState.create({
      doc: "screen demo:\n    vbox:\n        wnfh_set_time",
    });
    expect(
      statementPrefix(
        screenBlock,
        screenBlock.doc.toString().lastIndexOf("wnfh_set_time"),
      ),
    ).toBe("expression");

    const transformBlock = EditorState.create({
      doc: "transform demo:\n    wnfh_set_time",
    });
    expect(
      statementPrefix(
        transformBlock,
        transformBlock.doc.toString().lastIndexOf("wnfh_set_time"),
      ),
    ).toBe("expression");

    const dollar = EditorState.create({ doc: "$ wnfh_set_time" });
    expect(
      statementPrefix(
        dollar,
        dollar.doc.toString().lastIndexOf("wnfh_set_time"),
      ),
    ).toBe("dollar");

    const expression = EditorState.create({
      doc: "label demo:\n    if wnfh_Data.FlagGet",
    });
    expect(
      statementPrefix(
        expression,
        expression.doc.toString().lastIndexOf("wnfh_Data.FlagGet"),
      ),
    ).toBe("expression");
  });

  it("строит сниппеты функций с обязательными параметрами", () => {
    const setTime = functionById("wnfh_set_time");
    expect(functionSnippet(setTime, "script")).toBe(
      "$ wnfh_set_time()${0}",
    );
    expect(functionSnippet(setTime, "dollar")).toBe("wnfh_set_time()${0}");
    expect(functionSnippet(setTime, "expression")).toBe(
      "wnfh_set_time()${0}",
    );

    const volume = functionById("wnfh_set_volume");
    expect(functionSnippet(volume, "script")).toBe(
      "$ wnfh_set_volume(${1:channel}, ${2:value})${0}",
    );
    expect(functionSnippet(volume, "expression")).toBe(
      "wnfh_set_volume(${1:channel}, ${2:value})${0}",
    );

    const skip = functionById("wnfh_time_skip");
    expect(functionSnippet(skip, "script")).toBe(
      "call screen wnfh_time_skip(${1:ts})${0}",
    );

    const flagGet = functionById("wnfh_Data.FlagGet");
    expect(functionSnippet(flagGet, "expression")).toBe(
      "wnfh_Data.FlagGet(${1:key})${0}",
    );
  });

  it("показывает функции мода и Ren'Py при вводе и по Ctrl+Space", () => {
    expect(labels("w", 1)).toEqual([]);

    const prefix = "$ wnfh_se";
    const typedResult = complete(prefix, prefix.length);
    const typed = typedResult?.options.map((option) => option.label) ?? [];
    expect(typed).toContain("wnfh_set_time");
    expect(typed).toContain("wnfh_set_volume");
    expect(typedResult?.from).toBe(2);

    const dotted = "wnfh_Data.get_ach";
    expect(labels(dotted, dotted.length)).toContain(
      "wnfh_Data.get_achievement",
    );

    const command = labels("sh", 2);
    expect(command).toContain("show");

    const inDialogue = 'e "wnfh_se';
    expect(complete(inDialogue, inDialogue.length)).toBeNull();
    expect(complete(inDialogue, inDialogue.length, true)).not.toBeNull();

    const inComment = "$ wnfh_se # wnfh_m";
    expect(complete(inComment, inComment.length)).toBeNull();

    const afterString = 'show bg "room.png" at wnfh_se';
    expect(complete(afterString, afterString.length)).not.toBeNull();

    const all = complete("", 0, true);
    expect(all).not.toBeNull();
    const allLabels = all?.options.map((option) => option.label) ?? [];
    expect(allLabels).toContain("label");
    expect(allLabels).toContain("show");
    expect(allLabels).toContain("wnfh_set_time");
    const show = all?.options.find((option) => option.label === "show");
    expect(show?.type).toBe("keyword");
    expect(RENPY_COMMAND_TEMPLATES.label).toBe("label ${1:name}:\n\t${0}");
    expect(RENPY_COMMAND_TEMPLATES.menu).toContain('"${1:choice}"');
  });

  it("содержит описание и сигнатуру функции в подсказке", () => {
    const result = complete("$ wnfh_m", 8);
    const mute = result?.options.find(
      (option) => option.label === "wnfh_mute",
    );
    expect(mute).toBeDefined();
    expect(mute?.detail).toBe('(fade=2.5)');
    expect(mute?.info).toContain("Останавливает звук и музыку");
    expect(mute?.info).toContain("Параметры:");
  });

  it("предлагает объявления из сценариев и не дублирует функции базы", () => {
    const symbols = localSymbols();
    const options: ScenarioCompletionOptions = {
      functions,
      symbols,
      words: [],
    };

    const helper = symbols.find((symbol) => symbol.name === "local_helper");
    const screen = symbols.find((symbol) => symbol.name === "demo_screen");
    const transform = symbols.find(
      (symbol) => symbol.name === "demo_transform",
    );
    const label = symbols.find((symbol) => symbol.name === "genshtab_smoke");
    const klass = symbols.find((symbol) => symbol.name === "Helper");
    expect(helper && screen && transform && label && klass).toBeTruthy();

    expect(symbolSnippet(helper as ScenarioSymbol, "script")).toBe(
      "$ local_helper(${1:alpha})${0}",
    );
    expect(symbolSnippet(helper as ScenarioSymbol, "expression")).toBe(
      "local_helper(${1:alpha})${0}",
    );
    expect(symbolSnippet(screen as ScenarioSymbol, "script")).toBe(
      "demo_screen(${1:title})${0}",
    );
    expect(symbolSnippet(transform as ScenarioSymbol, "script")).toBeUndefined();
    expect(symbolSnippet(label as ScenarioSymbol, "script")).toBeUndefined();
    expect(symbolSnippet(klass as ScenarioSymbol, "script")).toBeUndefined();

    const doc = "label demo:\n    ";
    const state = EditorState.create({ doc });
    const result = getScenarioCompletions(
      new CompletionContext(state, doc.length, true),
      options,
    );
    const resultLabels = result?.options.map((option) => option.label) ?? [];
    expect(resultLabels).toContain("genshtab_smoke");
    expect(resultLabels).toContain("local_helper");
    expect(resultLabels).toContain("demo_screen");
    expect(resultLabels).toContain("demo_transform");
    expect(resultLabels).toContain("Helper");
    expect(
      resultLabels.filter((name) => name === "wnfh_set_time").length,
    ).toBe(1);
  });

  it("предлагает слова из текста только по началу слова", () => {
    const words = extractScenarioWords(
      "test/words.rpy",
      [
        "scene bg int_dining_hall_people_day with dissolve",
        "show bg int_dining_hall_people_day",
        "define not_int_middle = 1",
        "define int_admin_day = 2",
        "define shadow = 3",
      ].join("\n"),
    );
    const options: ScenarioCompletionOptions = {
      functions: [],
      symbols: [],
      words,
    };

    const intState = EditorState.create({ doc: "int" });
    const intResult = getScenarioCompletions(
      new CompletionContext(intState, 3, false),
      options,
    );
    const intLabels =
      intResult?.options.map((option) => option.label) ?? [];
    expect(intLabels).toContain("int_dining_hall_people_day");
    expect(intLabels).toContain("int_admin_day");
    expect(intLabels).not.toContain("not_int_middle");
    expect(intLabels).not.toContain("shadow");
    const dining = intResult?.options.find(
      (option) => option.label === "int_dining_hall_people_day",
    );
    expect(dining?.section).toMatchObject({ name: "Слова из текста" });
    expect(dining?.detail).toBe("×2");
    expect(dining?.info).toContain("Вхождений: 2");

    const shState = EditorState.create({ doc: "sh" });
    const shResult = getScenarioCompletions(
      new CompletionContext(shState, 2, false),
      options,
    );
    const shLabels =
      shResult?.options.map((option) => option.label) ?? [];
    expect(shLabels).toContain("shadow");
    expect(shLabels).not.toContain("int_admin_day");
    expect(
      shResult?.options.filter((option) => option.label === "show").length,
    ).toBe(1);
  });

  it("поддерживает готовый источник с динамическим каталогом", () => {
    const source = createScenarioCompletionSource(() => ({
      functions: [functionById("wnfh_mute")],
      symbols: localSymbols(),
      words: extractScenarioWords("test/words.rpy", "shadow int_admin_day"),
    }));
    const state = EditorState.create({ doc: "$ wnfh_m" });
    const result = source(new CompletionContext(state, state.doc.length, false));
    expect(result).not.toBeNull();
    if (result && "then" in result) throw new Error("ожидался синхронный результат");
    const resultLabels = result?.options.map((option) => option.label) ?? [];
    expect(resultLabels).toContain("wnfh_mute");
    expect(resultLabels).toContain("local_helper");

    const wordState = EditorState.create({ doc: "sh" });
    const wordResult = source(
      new CompletionContext(wordState, wordState.doc.length, false),
    );
    if (wordResult && "then" in wordResult) {
      throw new Error("ожидался синхронный результат");
    }
    const wordLabels =
      wordResult?.options.map((option) => option.label) ?? [];
    expect(wordLabels).toContain("shadow");
    expect(wordLabels).not.toContain("int_admin_day");
  });
});
