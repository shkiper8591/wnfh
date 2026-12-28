/* Автотесты чистых функций Штаба. Запуск:
 *   node tests/test_core.js
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const Core = require("../web/assets/core.js");
const knowledge = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "knowledge.json"), "utf8"));
const functions = knowledge.entries.filter((entry) => entry.type === "function");

function entry(id) {
  const found = functions.find((item) => item.id === id);
  assert.ok(found, "нет функции " + id);
  return found;
}

function build(id, mutate, options) {
  const item = entry(id);
  const values = Core.initialValues(item);
  if (mutate) mutate(values);
  return Core.buildCall(item, values, options || {});
}

const catalog = {
  achievement_keys: ["seledka", "post", "alarm"],
  channels: ["sound", "sound2", "music", "ambience"],
  time_values: ["day", "sunset", "night", "rain", "prologue"],
  choice_ids: ["d8_choice_n10"],
  documented: functions.map((item) => ({ call_name: item.call_name, name: item.call_name, kind: item.kind })),
};

test("все функции собираются с начальными значениями", () => {
  functions.forEach((item) => {
    const result = Core.buildCall(item, Core.initialValues(item), {});
    assert.equal(result.ok, true, item.id + ": " + result.error);
    assert.match(result.code, /^(?:\$ (?:wnfh_|\w+\()|wnfh_Data\.|call screen wnfh_time_skip\()/);
  });
});

test("все функции собираются с показом всех параметров", () => {
  functions.forEach((item) => {
    const result = Core.buildCall(item, Core.initialValues(item), { showAll: true });
    assert.equal(result.ok, true, item.id + " (showAll): " + result.error);
  });
});

test("wnfh_mute: короткий вызов и изменённое затухание", () => {
  assert.equal(build("wnfh_mute").code, "$ wnfh_mute()");
  assert.equal(build("wnfh_mute", (values) => { values.fade = "3.5"; }).code, "$ wnfh_mute(fade=3.5)");
  assert.equal(build("wnfh_mute", null, { showAll: true }).code, "$ wnfh_mute(fade=2.5)");
  assert.equal(build("wnfh_mute", (values) => { values.fade = "x"; }).ok, false);
  assert.equal(build("wnfh_mute", (values) => { values.fade = "-1"; }).errorParam, "fade");
});

test("wnfh_set_time: тема и отдельное время спрайтов", () => {
  assert.equal(build("wnfh_set_time").code, "$ wnfh_set_time()");
  assert.equal(
    build("wnfh_set_time", (values) => { values.time_of_day = "sunset"; }).code,
    '$ wnfh_set_time(time_of_day="sunset")'
  );
  assert.equal(
    build("wnfh_set_time", (values) => { values.time_of_day = "prologue"; values.sprite_time = "night"; }).code,
    '$ wnfh_set_time(time_of_day="prologue", sprite_time="night")'
  );
  assert.equal(
    build("wnfh_set_time", null, { showAll: true }).code,
    '$ wnfh_set_time(time_of_day="day")'
  );
});

test("wnfh_set_slot_data: экранирование строк и проверка главы", () => {
  const result = build("wnfh_set_slot_data", (values) => {
    values.scene = 'Утро "на заре"';
  });
  assert.equal(result.ok, true);
  assert.equal(result.code, '$ wnfh_set_slot_data(1, "24-07-1989", "Утро \\"на заре\\"")');
  assert.equal(build("wnfh_set_slot_data", (values) => { values.chapter = "6"; }).errorParam, "chapter");
  assert.equal(build("wnfh_set_slot_data", (values) => { values.chapter = "1.5"; }).ok, false);
  assert.equal(build("wnfh_set_slot_data", (values) => { values.scene = ""; }).errorParam, "scene");
});

test("wnfh_time_skip: экран, а не Python-функция", () => {
  assert.equal(build("wnfh_time_skip").code, 'call screen wnfh_time_skip("Прошло пять лет")');
  assert.equal(
    build("wnfh_time_skip", (values) => { values.ts_timer = "3"; }).code,
    'call screen wnfh_time_skip("Прошло пять лет", ts_timer=3)'
  );
  assert.equal(
    build("wnfh_time_skip", (values) => { values.ts_text_spd = "25"; values.ts_timer = "3"; }).code,
    'call screen wnfh_time_skip("Прошло пять лет", ts_text_spd=25, ts_timer=3)'
  );
  assert.equal(
    build("wnfh_time_skip", null, { showAll: true }).code,
    'call screen wnfh_time_skip("Прошло пять лет", ts_size=30, ts_transition=dissolve, ts_text_spd=False, ts_timer=5)'
  );
  assert.equal(
    build("wnfh_time_skip", (values) => { values.ts_timer = "0"; }).code,
    'call screen wnfh_time_skip("Прошло пять лет", ts_timer=0)'
  );
  assert.equal(build("wnfh_time_skip", (values) => { values.ts_text_spd = "0"; }).ok, false);
});

test("FlagSet и FlagGet: строки, bool и формат выражения", () => {
  assert.equal(build("wnfh_Data.FlagSet").code, '$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy")');
  assert.equal(
    build("wnfh_Data.FlagSet", (values) => { values.value = { kind: "bool", value: false }; }).code,
    '$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy", value=False)'
  );
  assert.equal(
    build("wnfh_Data.FlagSet", (values) => { values.value = { kind: "string", value: "miku" }; }).code,
    '$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy", value="miku")'
  );
  assert.equal(
    build("wnfh_Data.FlagSet", (values) => { values.initiator = "d8_choice_n1"; }).code,
    '$ wnfh_Data.FlagSet("d8_zavtrak_s_lenoy", initiator="d8_choice_n1")'
  );
  assert.equal(build("wnfh_Data.FlagGet").code, 'wnfh_Data.FlagGet("d8_zavtrak_s_lenoy")');
  assert.equal(
    build("wnfh_Data.FlagGet", null, { format: "statement" }).code,
    '$ wnfh_Data.FlagGet("d8_zavtrak_s_lenoy")'
  );
});

test("AddLove_points: словарь, несколько строк и ошибки", () => {
  assert.equal(build("wnfh_Data.AddLove_points").code, '$ wnfh_Data.AddLove_points({"kat": 1})');
  assert.equal(
    build("wnfh_Data.AddLove_points", (values) => {
      values.lovepoints = [{ key: "kat", value: "1" }, { key: "un", value: "-2" }, { key: "dv", value: "0.5" }];
    }).code,
    '$ wnfh_Data.AddLove_points({"kat": 1, "un": -2, "dv": 0.5})'
  );
  assert.equal(
    build("wnfh_Data.AddLove_points", (values) => { values.lovepoints = []; }).ok,
    false
  );
  assert.equal(
    build("wnfh_Data.AddLove_points", (values) => {
      values.lovepoints = [{ key: "kat", value: "1" }, { key: "kat", value: "2" }];
    }).ok,
    false
  );
  assert.equal(
    build("wnfh_Data.AddLove_points", (values) => { values.lovepoints = [{ key: "kat", value: "abc" }]; }).errorParam,
    "lovepoints"
  );
});

test("wnfh_play_random: список, строки и канал", () => {
  assert.equal(
    build("wnfh_play_random", (values) => { values.list = "wnfh_sfx_list[\"meow1\"]\nwnfh_sfx_list[\"meow2\"]"; }).code,
    "$ wnfh_play_random([wnfh_sfx_list[\"meow1\"], wnfh_sfx_list[\"meow2\"]])"
  );
  assert.equal(
    build("wnfh_play_random", (values) => {
      values.list = "wnfh_sfx_list[\"meow1\"]";
      values.channel = "music";
    }).code,
    '$ wnfh_play_random([wnfh_sfx_list["meow1"]], channel="music")'
  );
  assert.equal(build("wnfh_play_random", (values) => { values.list = "\n \n"; }).ok, false);
});

test("wnfh_set_mode: идентификатор, а не строка", () => {
  assert.equal(build("wnfh_set_mode").code, "$ wnfh_set_mode()");
  assert.equal(build("wnfh_set_mode", (values) => { values.mode = "nvl"; }).code, "$ wnfh_set_mode(mode=nvl)");
  const raw = entry("wnfh_set_mode");
  const values = Core.initialValues(raw);
  values.mode = '"nvl"';
  assert.equal(Core.buildCall(raw, values, {}).ok, false);
});

test("анализатор: корректный фрагмент не даёт замечаний", () => {
  const snippet = [
    "# комментарий: $ wnfh_set_time(\"prolog\")",
    "label demo:",
    "    $ wnfh_set_time(\"sunset\")",
    "    $ wnfh_set_slot_data(1, \"24-07-1989\", \"Утро\")",
    "    $ wnfh_Data.FlagSet(\"demo_flag\")",
    "    if wnfh_Data.FlagGet(\"demo_flag\"):",
    "        $ wnfh_Data.get_achievement(\"seledka\")",
    "    if wnfh_Data.getChoice_result_number(\"d8_choice_n10\") == 2:",
    "        $ wnfh_Data.AddLove_points({\"kat\": 1})",
    "    call screen wnfh_time_skip(\"Прошло пять лет\")",
  ].join("\n");
  assert.deepEqual(Core.analyzeSnippet(snippet, catalog), []);
});

test("анализатор: находит характерные ошибки", () => {
  const snippet = [
    "wnfh_mute()",
    "    wnfh_set_time(\"prolog\")",
    "    $ wnfh_set_time(\"\")",
    "    $ wnfh_set_mode(\"nvl\")",
    "    $ wnfh_Data.get_achievement(\"nope\")",
    "    $ wnfh_get_achievement(\"seledka\")",
    "    $ wnfh_play_random(\"sound.ogg\")",
    "    $ wnfh_Data.AddLove_points(\"kat\")",
    "    $ wnfh_Data.getChoice_result_points(\"a\", \"b\")",
    "    $ wnfh_Data.getChoice_result_number(\"missing\")",
    "    $ wnfh_Data.FlagSet(\"x\") == True",
    "    $ wnfh_set_volume(\"nope\", 0.5)",
    "    $ wnfh_set_volume(\"sound\", 1.5)",
    "    $ call screen wnfh_time_skip(\"ok\")",
    "    $ wnfh_time_skip(\"bad\")",
  ].join("\n");
  const issues = Core.analyzeSnippet(snippet, catalog);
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
  ].forEach((code) => assert.ok(codes.has(code), "не найдена проверка " + code));
  assert.equal(issues.filter((issue) => issue.code === "invalid_time").length, 2);
  assert.ok(issues.every((issue) => issue.line >= 1 && issue.message && issue.hint));
});

test("анализатор: комментарии и docstring-и игнорируются", () => {
  const snippet = [
    "# $ wnfh_set_time(\"prolog\")",
    '"""Пример в документации:',
    "$ wnfh_set_time(\"bad\")",
    '"""',
    "$ wnfh_set_time(\"sunset\")",
  ].join("\n");
  assert.deepEqual(Core.analyzeSnippet(snippet, catalog), []);
});

test("HTML-экранирование и inline-разметка", () => {
  assert.equal(Core.escapeHtml('<a href="x">&\'</a>'), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
  assert.equal(Core.formatInline("Вызовите `wnfh_mute()` — **важно**"), "Вызовите <code>wnfh_mute()</code> — <strong>важно</strong>");
  assert.equal(Core.formatInline("<script>alert(1)</script>"), "&lt;script&gt;alert(1)&lt;/script&gt;");
});
