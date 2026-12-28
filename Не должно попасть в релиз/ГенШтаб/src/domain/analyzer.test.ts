import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { FunctionEntry, KnowledgeDocument } from "../../shared/api";
import {
  analyzeSnippet,
  type AnalysisCatalog,
} from "./analyzer";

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

const catalog: AnalysisCatalog = {
  achievement_keys: ["seledka", "post", "alarm"],
  channels: ["sound", "sound2", "music", "ambience"],
  time_values: ["day", "sunset", "night", "rain", "prologue"],
  choice_ids: ["d8_choice_n10"],
  documented: functions.map((item) => ({
    call_name: item.call_name,
    kind: item.kind,
  })),
};

describe("проверка фрагмента", () => {
  it("корректный фрагмент не даёт замечаний", () => {
    const snippet = [
      '# комментарий: $ wnfh_set_time("prolog")',
      "label demo:",
      '    $ wnfh_set_time("sunset")',
      '    $ wnfh_set_slot_data(1, "24-07-1989", "Утро")',
      '    $ wnfh_Data.FlagSet("demo_flag")',
      '    if wnfh_Data.FlagGet("demo_flag"):',
      '        $ wnfh_Data.get_achievement("seledka")',
      '    if wnfh_Data.getChoice_result_number("d8_choice_n10") == 2:',
      '        $ wnfh_Data.AddLove_points({"kat": 1})',
      '    call screen wnfh_time_skip("Прошло пять лет")',
    ].join("\n");
    expect(analyzeSnippet(snippet, catalog)).toEqual([]);
  });

  it("находит характерные ошибки", () => {
    const snippet = [
      "wnfh_mute()",
      '    wnfh_set_time("prolog")',
      '    $ wnfh_set_time("")',
      '    $ wnfh_set_mode("nvl")',
      '    $ wnfh_Data.get_achievement("nope")',
      '    $ wnfh_get_achievement("seledka")',
      '    $ wnfh_play_random("sound.ogg")',
      '    $ wnfh_Data.AddLove_points("kat")',
      '    $ wnfh_Data.getChoice_result_points("a", "b")',
      '    $ wnfh_Data.getChoice_result_number("missing")',
      '    $ wnfh_Data.FlagSet("x") == True',
      '    $ wnfh_set_volume("nope", 0.5)',
      '    $ wnfh_set_volume("sound", 1.5)',
      '    $ call screen wnfh_time_skip("ok")',
      '    $ wnfh_time_skip("bad")',
    ].join("\n");
    const issues = analyzeSnippet(snippet, catalog);
    const codes = new Set(issues.map((issue) => issue.code));
    [
      "missing_dollar",
      "invalid_time",
      "mode_as_string",
      "unknown_achievement",
      "legacy_achievement_call",
      "random_without_list",
      "love_points_not_dict",
      "legacy_points_method",
      "unknown_choice_id",
      "flagset_comparison",
      "unknown_channel",
      "volume_out_of_range",
      "screen_with_dollar",
      "screen_as_function",
    ].forEach((code) => expect(codes.has(code), `не найдена проверка ${code}`).toBe(true));
    expect(issues.filter((issue) => issue.code === "invalid_time")).toHaveLength(2);
    expect(
      issues.every(
        (issue) => issue.line >= 1 && issue.message && issue.hint,
      ),
    ).toBe(true);
  });

  it("игнорирует комментарии и docstring-и", () => {
    const snippet = [
      '# $ wnfh_set_time("prolog")',
      '"""Пример в документации:',
      '$ wnfh_set_time("bad")',
      '"""',
      '$ wnfh_set_time("sunset")',
    ].join("\n");
    expect(analyzeSnippet(snippet, catalog)).toEqual([]);
  });
});
