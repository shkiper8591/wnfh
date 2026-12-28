import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ScenarioTreeEntry } from "../../shared/api";
import {
  listScenarioSymbols,
  listScenarioTree,
  listScenarioWords,
  readScenarioFile,
  saveScenarioFile,
} from "../../electron/scenarios";
import {
  filterScenarioFiles,
  flattenScenarioTree,
  formatScenarioSize,
  scenarioDirectory,
} from "./scenarioFiles";

describe("поиск и дерево сценариев", () => {
  const tree: ScenarioTreeEntry[] = [
    {
      type: "directory",
      name: "days",
      path: "days",
      children: [
        {
          type: "directory",
          name: "day_7",
          path: "days/day_7",
          children: [
            {
              type: "file",
              name: "dinner.rpy",
              path: "days/day_7/dinner.rpy",
            },
          ],
        },
        {
          type: "file",
          name: "kat_meeting.rpy",
          path: "days/kat_meeting.rpy",
        },
      ],
    },
    { type: "file", name: "main.rpy", path: "main.rpy" },
  ];

  it("разворачивает дерево в стабильный список файлов", () => {
    const files = flattenScenarioTree(tree);
    expect(files.map((file) => file.path)).toEqual([
      "days/day_7/dinner.rpy",
      "days/kat_meeting.rpy",
      "main.rpy",
    ]);
    expect(files[0]).toEqual({
      path: "days/day_7/dinner.rpy",
      name: "dinner.rpy",
      directory: "days/day_7",
    });
    expect(scenarioDirectory("main.rpy")).toBe("");
  });

  it("фильтрует по пути и ставит совпадения в имени выше", () => {
    const files = flattenScenarioTree(tree);
    expect(filterScenarioFiles(files, "  ").map((file) => file.name)).toEqual([
      "dinner.rpy",
      "kat_meeting.rpy",
      "main.rpy",
    ]);
    expect(
      filterScenarioFiles(files, "kat").map((file) => file.name),
    ).toEqual(["kat_meeting.rpy"]);
    expect(
      filterScenarioFiles(files, "day_7 dinner").map((file) => file.name),
    ).toEqual(["dinner.rpy"]);

    const ranked = filterScenarioFiles(
      [
        {
          path: "days/old_main_story.rpy",
          name: "old_main_story.rpy",
          directory: "days",
        },
        {
          path: "config/main.rpy",
          name: "main.rpy",
          directory: "config",
        },
      ],
      "main",
    );
    expect(ranked.map((file) => file.name)).toEqual([
      "main.rpy",
      "old_main_story.rpy",
    ]);
  });

  it("форматирует размер файла по-русски", () => {
    expect(formatScenarioSize(512)).toBe("512 Б");
    expect(formatScenarioSize(2048)).toBe("2,0 КБ");
    expect(formatScenarioSize(2 * 1024 * 1024)).toBe("2,0 МБ");
  });
});

describe("файловый сервис редактора", () => {
  let modDir: string;
  let scripts: string;
  let mainFile: string;

  beforeEach(() => {
    modDir = mkdtempSync(path.join(os.tmpdir(), "genshtab-scenarios-"));
    scripts = path.join(modDir, "scripts");
    mkdirSync(path.join(scripts, "config"), { recursive: true });
    mkdirSync(path.join(scripts, "empty"), { recursive: true });
    mainFile = path.join(scripts, "config", "main.rpy");
    writeFileSync(
      mainFile,
      "\ufefflabel main:\r\n    e \"Привет\"\r\n",
      "utf8",
    );
    writeFileSync(path.join(scripts, "alpha.rpy"), "label alpha:\r\n    pass\r\n", "utf8");
    writeFileSync(path.join(scripts, "zeta.rpy"), "label zeta:\r\n    pass\r\n", "utf8");
    writeFileSync(path.join(scripts, "notes.txt"), "не сценарий", "utf8");
    writeFileSync(path.join(scripts, "alpha.rpyc"), "бинарник", "utf8");
    writeFileSync(path.join(scripts, ".hidden.rpy"), "label hidden:\n    pass\n", "utf8");
    const oldTime = new Date(2020, 0, 1, 0, 0, 0);
    utimesSync(mainFile, oldTime, oldTime);
  });

  afterEach(() => {
    rmSync(modDir, { recursive: true, force: true });
  });

  it("показывает только .rpy и сортирует папки перед файлами", () => {
    const tree = listScenarioTree(modDir);
    expect(tree.map((entry) => [entry.type, entry.name])).toEqual([
      ["directory", "config"],
      ["file", "alpha.rpy"],
      ["file", "zeta.rpy"],
    ]);
    expect(tree[0].children?.map((entry) => entry.name)).toEqual(["main.rpy"]);
  });

  it("читает UTF-8, сохраняет BOM и CRLF и приводит текст к LF", () => {
    const file = readScenarioFile(modDir, "config\\main.rpy");
    expect(file.path).toBe("config/main.rpy");
    expect(file.name).toBe("main.rpy");
    expect(file.bom).toBe(true);
    expect(file.eol).toBe("crlf");
    expect(file.content).toBe("label main:\n    e \"Привет\"\n");
    expect(file.modified_at).toBe(new Date(2020, 0, 1).getTime());
  });

  it("сохраняет с исходным EOL/BOM и обнаруживает внешние изменения", () => {
    const opened = readScenarioFile(modDir, "config/main.rpy");
    const saved = saveScenarioFile(modDir, {
      path: opened.path,
      content: opened.content.replace("Привет", "Пока"),
      eol: opened.eol,
      bom: opened.bom,
      expected_modified_at: opened.modified_at,
    });
    expect(saved.status).toBe("saved");
    expect(saved.modified_at).toBeGreaterThan(opened.modified_at);
    expect(saved.size).toBe(Buffer.byteLength("\ufefflabel main:\r\n    e \"Пока\"\r\n"));
    expect(readFileSync(mainFile, "utf8")).toBe(
      "\ufefflabel main:\r\n    e \"Пока\"\r\n",
    );

    const conflict = saveScenarioFile(modDir, {
      path: opened.path,
      content: "должно быть отклонено\n",
      eol: opened.eol,
      bom: opened.bom,
      expected_modified_at: opened.modified_at,
    });
    expect(conflict.status).toBe("conflict");
    expect(readFileSync(mainFile, "utf8")).toBe(
      "\ufefflabel main:\r\n    e \"Пока\"\r\n",
    );

    const forced = saveScenarioFile(modDir, {
      path: opened.path,
      content: "label main:\n    return\n",
      eol: "lf",
      bom: false,
      expected_modified_at: null,
    });
    expect(forced.status).toBe("saved");
    expect(readFileSync(mainFile, "utf8")).toBe(
      "label main:\n    return\n",
    );
    expect(readScenarioFile(modDir, opened.path).bom).toBe(false);
  });

  it("не выпускает за пределы scripts и проверяет расширение", () => {
    expect(() => readScenarioFile(modDir, "../outside.rpy")).toThrow(
      /выходит|относительным/,
    );
    expect(() => readScenarioFile(modDir, "config/../alpha.rpy")).toThrow(
      /выходит/,
    );
    expect(() => readScenarioFile(modDir, "C:/alpha.rpy")).toThrow(
      /относительным/,
    );
    expect(() => readScenarioFile(modDir, "alpha.txt")).toThrow(/\.rpy/);
    expect(() => readScenarioFile(modDir, "missing.rpy")).toThrow(/не найден/);
  });

  it("сообщает о файле не в UTF-8 вместо тихой порчи текста", () => {
    writeFileSync(path.join(scripts, "broken.rpy"), Buffer.from([0xff, 0xfe, 0x00]));
    expect(() => readScenarioFile(modDir, "broken.rpy")).toThrow(/UTF-8/);
  });

  it("собирает функции, метки, экраны, трансформы и классы для подсказок", () => {
    writeFileSync(
      path.join(scripts, "defs.rpy"),
      [
        "init python:",
        "    def helper(alpha, beta=2):",
        "        return alpha + beta",
        "    def __init__(self):",
        "        pass",
        "label wnfh_demo:",
        "    pass",
        "screen demo_screen(title, size=20):",
        "    pass",
        "transform demo_transform(x=0):",
        "    pass",
        "class Helper(object):",
        "    pass",
        '"""',
        "def not_a_real_function():",
        "    pass",
        '"""',
      ].join("\n"),
      "utf8",
    );
    const symbols = listScenarioSymbols(modDir).filter(
      (symbol) => symbol.file === "defs.rpy",
    );
    expect(symbols.map((symbol) => `${symbol.kind}:${symbol.name}`)).toEqual([
      "function:helper",
      "label:wnfh_demo",
      "screen:demo_screen",
      "transform:demo_transform",
      "class:Helper",
    ]);
    const helper = symbols[0];
    expect(helper.line).toBe(2);
    expect(helper.signature).toBe("def helper(alpha, beta=2)");
    expect(helper.params).toEqual([
      { name: "alpha", optional: false },
      { name: "beta", optional: true },
    ]);
  });

  it("собирает словарь слов из текста с частотой и первым вхождением", () => {
    writeFileSync(
      path.join(scripts, "words.rpy"),
      [
        "scene bg int_dining_hall_people_day with dissolve",
        "show bg int_dining_hall_people_day",
        "$ value = int_dining_hall_people_day",
      ].join("\n"),
      "utf8",
    );
    const words = listScenarioWords(modDir);
    const dining = words.find(
      (entry) => entry.word === "int_dining_hall_people_day",
    );
    expect(dining).toEqual({
      word: "int_dining_hall_people_day",
      count: 3,
      file: "words.rpy",
      line: 1,
    });
    expect(words.some((entry) => entry.word === "bg")).toBe(true);
    expect(words.some((entry) => entry.word.length < 2)).toBe(false);
  });
});
