import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type {
  FunctionEntry,
  KnowledgeDocument,
  ParamDef,
} from "../../shared/api";
import {
  buildCall,
  initialValues,
  type BuildOptions,
  type BuilderValues,
} from "./builder";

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

function entry(id: string): FunctionEntry {
  const found = functions.find((item) => item.id === id);
  if (!found) throw new Error(`нет функции ${id}`);
  return found;
}

function mutate(
  item: FunctionEntry,
  change?: (values: BuilderValues) => void,
  options?: BuildOptions,
) {
  const values = initialValues(item);
  change?.(values);
  return buildCall(item, values, options);
}

function build(
  id: string,
  change?: (values: BuilderValues) => void,
  options?: BuildOptions,
): string {
  const result = mutate(entry(id), change, options);
  if (!result.ok) throw new Error(`${id}: ${result.error}`);
  return result.code;
}

describe("конструктор вызова", () => {
  it("собирает все функции с начальными значениями и с показом всех параметров", () => {
    for (const item of functions) {
      const normal = buildCall(item, initialValues(item), {});
      expect(normal.ok, `${item.id}: ${normal.ok ? "" : normal.error}`).toBe(true);
      if (!normal.ok) continue;
      expect(normal.code).toMatch(
        /^(?:\$ (?:wnfh_|\w+\()|wnfh_Data\.|call screen wnfh_time_skip\()/,
      );
      const full = buildCall(item, initialValues(item), { showAll: true });
      expect(full.ok, `${item.id} (showAll): ${full.ok ? "" : full.error}`).toBe(
        true,
      );
    }
  });

  it("wnfh_mute: короткий вызов и изменённое затухание", () => {
    expect(build("wnfh_mute")).toBe("$ wnfh_mute()");
    expect(build("wnfh_mute", (values) => (values.fade = "3.5"))).toBe(
      "$ wnfh_mute(fade=3.5)",
    );
    expect(build("wnfh_mute", undefined, { showAll: true })).toBe(
      "$ wnfh_mute(fade=2.5)",
    );
    expect(mutate(entry("wnfh_mute"), (values) => (values.fade = "x")).ok).toBe(
      false,
    );
    const negative = mutate(entry("wnfh_mute"), (values) => (values.fade = "-1"));
    expect(negative.ok).toBe(false);
    if (!negative.ok) expect(negative.errorParam).toBe("fade");
  });

  it("wnfh_set_time: тема, отдельное время спрайтов и пустые необязательные поля", () => {
    expect(build("wnfh_set_time")).toBe("$ wnfh_set_time()");
    expect(
      build("wnfh_set_time", (values) => (values.time_of_day = "sunset")),
    ).toBe('$ wnfh_set_time(time_of_day="sunset")');
    expect(
      build("wnfh_set_time", (values) => {
        values.time_of_day = "prologue";
        values.sprite_time = "night";
      }),
    ).toBe('$ wnfh_set_time(time_of_day="prologue", sprite_time="night")');
    expect(build("wnfh_set_time", undefined, { showAll: true })).toBe(
      '$ wnfh_set_time(time_of_day="day")',
    );
    expect(
      build(
        "wnfh_set_time",
        (values) => {
          values.time_of_day = "";
          values.sprite_time = "";
        },
        { showAll: true },
      ),
    ).toBe("$ wnfh_set_time()");
  });

  it("wnfh_set_slot_data: экранирование строк и проверка главы", () => {
    expect(
      build("wnfh_set_slot_data", (values) => {
        values.scene = 'Утро "на заре"';
      }),
    ).toBe('$ wnfh_set_slot_data(1, "24-07-1989", "Утро \\"на заре\\"")');
    const tooHigh = mutate(
      entry("wnfh_set_slot_data"),
      (values) => (values.chapter = "6"),
    );
    expect(tooHigh.ok).toBe(false);
    if (!tooHigh.ok) expect(tooHigh.errorParam).toBe("chapter");
    expect(
      mutate(entry("wnfh_set_slot_data"), (values) => (values.chapter = "1.5")).ok,
    ).toBe(false);
    const emptyScene = mutate(
      entry("wnfh_set_slot_data"),
      (values) => (values.scene = ""),
    );
    expect(emptyScene.ok).toBe(false);
    if (!emptyScene.ok) expect(emptyScene.errorParam).toBe("scene");
  });

  it("wnfh_time_skip: экран, а не Python-функция", () => {
    expect(build("wnfh_time_skip")).toBe(
      'call screen wnfh_time_skip("Прошло пять лет")',
    );
    expect(
      build("wnfh_time_skip", (values) => (values.ts_timer = "3")),
    ).toBe('call screen wnfh_time_skip("Прошло пять лет", ts_timer=3)');
    expect(
      build("wnfh_time_skip", (values) => {
        values.ts_text_spd = "25";
        values.ts_timer = "3";
      }),
    ).toBe(
      'call screen wnfh_time_skip("Прошло пять лет", ts_text_spd=25, ts_timer=3)',
    );
    expect(build("wnfh_time_skip", undefined, { showAll: true })).toBe(
      'call screen wnfh_time_skip("Прошло пять лет", ts_size=30, ts_transition=dissolve, ts_text_spd=False, ts_timer=5)',
    );
    expect(
      build("wnfh_time_skip", (values) => (values.ts_timer = "0")),
    ).toBe('call screen wnfh_time_skip("Прошло пять лет", ts_timer=0)');
    expect(
      mutate(entry("wnfh_time_skip"), (values) => (values.ts_text_spd = "0")).ok,
    ).toBe(false);
  });

  it("FlagSet и FlagGet: строки, bool и формат выражения", () => {
    expect(build("wnfh_Data.FlagSet")).toBe(
      '$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy")',
    );
    expect(
      build("wnfh_Data.FlagSet", (values) => {
        values.value = { kind: "bool", value: false };
      }),
    ).toBe('$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy", value=False)');
    expect(
      build("wnfh_Data.FlagSet", (values) => {
        values.value = { kind: "string", value: "miku" };
      }),
    ).toBe('$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy", value="miku")');
    expect(
      build("wnfh_Data.FlagSet", (values) => {
        values.initiator = "d8_choice_n1";
      }),
    ).toBe(
      '$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy", initiator="d8_choice_n1")',
    );
    expect(build("wnfh_Data.FlagGet")).toBe(
      'wnfh_Data.FlagGet("d8_zavtrak_s_lenoy")',
    );
    expect(
      build("wnfh_Data.FlagGet", undefined, { format: "statement" }),
    ).toBe('$ wnfh_Data.FlagGet("d8_zavtrak_s_lenoy")');
  });

  it("AddLove_points: словарь, несколько строк и ошибки", () => {
    expect(build("wnfh_Data.AddLove_points")).toBe(
      '$ wnfh_Data.AddLove_points({"kat": 1})',
    );
    expect(
      build("wnfh_Data.AddLove_points", (values) => {
        values.lovepoints = [
          { key: "kat", value: "1" },
          { key: "un", value: "-2" },
          { key: "dv", value: "0.5" },
        ];
      }),
    ).toBe('$ wnfh_Data.AddLove_points({"kat": 1, "un": -2, "dv": 0.5})');
    expect(
      mutate(entry("wnfh_Data.AddLove_points"), (values) => {
        values.lovepoints = [];
      }).ok,
    ).toBe(false);
    expect(
      mutate(entry("wnfh_Data.AddLove_points"), (values) => {
        values.lovepoints = [
          { key: "kat", value: "1" },
          { key: "kat", value: "2" },
        ];
      }).ok,
    ).toBe(false);
    const invalid = mutate(entry("wnfh_Data.AddLove_points"), (values) => {
      values.lovepoints = [{ key: "kat", value: "abc" }];
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.errorParam).toBe("lovepoints");
  });

  it("wnfh_play_random: список, строки и канал", () => {
    expect(
      build("wnfh_play_random", (values) => {
        values.list = 'wnfh_sfx_list["meow1"]\nwnfh_sfx_list["meow2"]';
      }),
    ).toBe(
      '$ wnfh_play_random([wnfh_sfx_list["meow1"], wnfh_sfx_list["meow2"]])',
    );
    expect(
      build("wnfh_play_random", (values) => {
        values.list = 'wnfh_sfx_list["meow1"]';
        values.channel = "music";
      }),
    ).toBe(
      '$ wnfh_play_random([wnfh_sfx_list["meow1"]], channel="music")',
    );
    expect(
      mutate(entry("wnfh_play_random"), (values) => (values.list = "\n \n")).ok,
    ).toBe(false);
  });

  it("wnfh_set_mode: идентификатор, а не строка", () => {
    expect(build("wnfh_set_mode")).toBe("$ wnfh_set_mode()");
    expect(build("wnfh_set_mode", (values) => (values.mode = "nvl"))).toBe(
      "$ wnfh_set_mode(mode=nvl)",
    );
    const raw = entry("wnfh_set_mode");
    const values = initialValues(raw);
    values.mode = '"nvl"';
    expect(buildCall(raw, values, {}).ok).toBe(false);
  });
});

describe("типы параметров", () => {
  it("описывает контроль для каждого параметра функции", () => {
    const controls = new Set(
      functions.flatMap((item) =>
        item.params.map((param: ParamDef) => param.control),
      ),
    );
    expect(controls).toContain("dict_points");
    expect(controls).toContain("flag_value");
    expect(controls).toContain("spd_number");
  });
});
