import type { Severity } from "../../shared/api";

export interface AnalysisIssue {
  line: number;
  severity: Severity;
  code: string;
  function: string;
  message: string;
  hint: string;
  excerpt: string;
}

export interface AnalysisCatalog {
  time_values?: string[];
  channels?: string[];
  achievement_keys?: string[];
  choice_ids?: string[];
  documented?: Array<{ call_name?: string; name?: string; kind?: string }>;
}

const DEFAULT_TIME_VALUES = ["day", "sunset", "night", "rain", "prologue"];
const DEFAULT_CHANNELS = [
  "sound",
  "sound2",
  "sound3",
  "sound_loop",
  "sound_loop2",
  "sound_loop3",
  "ambience",
  "ambience_2",
  "music",
];

function stripComment(line: string): string {
  let quote: string | null = null;
  let escaped = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line.charAt(index);
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "#") {
      return line.slice(0, index);
    }
  }
  return line;
}

function nextTripleState(line: string, current: string | null): string | null {
  let state = current;
  let index = 0;
  while (index < line.length - 2) {
    let found: string | null = null;
    if (line.slice(index, index + 3) === '"""') found = '"""';
    else if (line.slice(index, index + 3) === "'''") found = "'''";
    if (found) {
      if (state === found) state = null;
      else if (state === null) state = found;
      index += 3;
      continue;
    }
    index += 1;
  }
  return state;
}

export function analyzeSnippet(
  text: string,
  catalog: AnalysisCatalog = {},
): AnalysisIssue[] {
  const timeValues = catalog.time_values ?? DEFAULT_TIME_VALUES;
  const channels = catalog.channels ?? DEFAULT_CHANNELS;
  const achievementKeys = catalog.achievement_keys ?? [];
  const choiceIds = catalog.choice_ids ?? [];
  const documented = new Map<string, string>();
  for (const entry of catalog.documented ?? []) {
    const name = entry.call_name ?? entry.name;
    if (name) documented.set(name, entry.kind ?? "python");
  }

  const issues: AnalysisIssue[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let triple: string | null = null;
  let pythonIndent: number | null = null;

  function addIssue(
    line: number,
    severity: Severity,
    code: string,
    func: string,
    message: string,
    hint: string,
    excerpt: string,
  ): void {
    issues.push({
      line,
      severity,
      code,
      function: func,
      message,
      hint,
      excerpt: excerpt.slice(0, 180),
    });
  }

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const raw = lines[index];
    const hadTriple = triple !== null;
    triple = nextTripleState(raw, triple);
    if (hadTriple) continue;
    const code = stripComment(raw);
    const stripped = code.trim();
    if (!stripped) continue;
    if (triple !== null) continue;

    const indent = code.length - code.replace(/^[ \t]+/, "").length;
    if (pythonIndent !== null && indent <= pythonIndent) pythonIndent = null;
    if (/^\s*(?:init\s+-?\d+\s+)?python(?:\s+\w+)*\s*:\s*$/.test(code)) {
      pythonIndent = indent;
      continue;
    }

    if (/\$\s*call\s+screen\s+wnfh_time_skip\s*\(/.test(code)) {
      addIssue(
        lineNo,
        "error",
        "screen_with_dollar",
        "wnfh_time_skip",
        "Экран таймскипа вызван с $.",
        "Уберите $ и используйте: call screen wnfh_time_skip(...).",
        stripped,
      );
    }
    const screenAsFunction =
      /(?:^|[^\w.])\$?\s*wnfh_time_skip\s*\(/.test(code);
    if (
      screenAsFunction &&
      !/call\s+screen\s+wnfh_time_skip\s*\(/.test(code) &&
      !/^\s*screen\s+wnfh_time_skip\b/.test(code) &&
      !/^\s*def\s+wnfh_time_skip\b/.test(code)
    ) {
      addIssue(
        lineNo,
        "error",
        "screen_as_function",
        "wnfh_time_skip",
        "wnfh_time_skip вызван как Python-функция.",
        "Таймскип вызывается только как экран: call screen wnfh_time_skip(...).",
        stripped,
      );
    }

    if (pythonIndent === null) {
      const direct =
        /^(wnfh_Data\.[A-Za-z_]\w*|wnfh_[A-Za-z_]\w*|nvl_clear)\s*\(/.exec(
          stripped,
        );
      if (direct) {
        const kind = documented.get(direct[1]);
        if (kind && kind !== "screen") {
          addIssue(
            lineNo,
            "error",
            "missing_dollar",
            direct[1],
            "Вызов функции Python начинается без $.",
            `Поставьте $ перед вызовом: $ ${direct[1]}(...).`,
            stripped,
          );
        }
      }
    }

    let match: RegExpExecArray | null;
    const timeRe =
      /(?:^|[^\w.])wnfh_set_time\s*\(\s*(?:time_of_day\s*=\s*)?(["'])(.*?)\1/g;
    while ((match = timeRe.exec(code)) !== null) {
      if (!timeValues.includes(match[2])) {
        addIssue(
          lineNo,
          "error",
          "invalid_time",
          "wnfh_set_time",
          `Недопустимое значение времени суток: "${match[2]}".`,
          `Допустимы только: ${timeValues.map((value) => `"${value}"`).join(", ")}.`,
          stripped,
        );
      }
    }

    const modeRe = /(?:^|[^\w.])wnfh_set_mode\s*\(\s*(["'])(.*?)\1/g;
    while ((match = modeRe.exec(code)) !== null) {
      addIssue(
        lineNo,
        "error",
        "mode_as_string",
        "wnfh_set_mode",
        `Режим передан строкой: "${match[2]}".`,
        "Используйте идентификаторы adv или nvl без кавычек: $ wnfh_set_mode(nvl).",
        stripped,
      );
    }

    const achievementRe =
      /wnfh_Data\.get_achievement\s*\(\s*(["'])([^"']+)\1/g;
    while ((match = achievementRe.exec(code)) !== null) {
      if (!achievementKeys.includes(match[2])) {
        addIssue(
          lineNo,
          "error",
          "unknown_achievement",
          "wnfh_Data.get_achievement",
          `Достижение "${match[2]}" не найдено в wnfh_ach_list.`,
          "Сверьте ключ со списком wnfh_ach_list в scripts/config/wnfh_lists.rpy.",
          stripped,
        );
      }
    }
    if (
      /(?:^|[^\w.])wnfh_get_achievement\s*\(/.test(code) &&
      !/def\s+wnfh_get_achievement/.test(code)
    ) {
      addIssue(
        lineNo,
        "error",
        "legacy_achievement_call",
        "wnfh_Data.get_achievement",
        "Встретился вызов устаревшего имени wnfh_get_achievement.",
        'В основном сценарии используйте $ wnfh_Data.get_achievement("ключ").',
        stripped,
      );
    }

    if (/wnfh_play_random\s*\(\s*["']/.test(code)) {
      addIssue(
        lineNo,
        "error",
        "random_without_list",
        "wnfh_play_random",
        "В wnfh_play_random передана строка вместо списка.",
        'Передайте список: $ wnfh_play_random([wnfh_sfx_list["meow1"], wnfh_sfx_list["meow2"]]).',
        stripped,
      );
    }
    if (/wnfh_Data\.AddLove_points\s*\(\s*["'\[]/.test(code)) {
      addIssue(
        lineNo,
        "error",
        "love_points_not_dict",
        "wnfh_Data.AddLove_points",
        "В AddLove_points передан не словарь.",
        'Используйте фигурные скобки и пары «тег: число»: $ wnfh_Data.AddLove_points({"kat": 1}).',
        stripped,
      );
    }
    if (/wnfh_Data\.getChoice_result_points\s*\(/.test(code)) {
      addIssue(
        lineNo,
        "error",
        "legacy_points_method",
        "wnfh_Data.getChoice_result_points",
        "Вызван нерабочий унаследованный метод getChoice_result_points.",
        "В текущем коде он всегда выбрасывает исключение. Для суммы используйте getChoice_points_sum.",
        stripped,
      );
    }

    const channelRe = /(?:^|[^\w.])wnfh_set_volume\s*\(\s*(["'])([^"']*)\1/g;
    while ((match = channelRe.exec(code)) !== null) {
      if (!channels.includes(match[2])) {
        addIssue(
          lineNo,
          "error",
          "unknown_channel",
          "wnfh_set_volume",
          `Неизвестный аудиоканал: "${match[2]}".`,
          `Допустимые каналы: ${channels.join(", ")}.`,
          stripped,
        );
      }
    }
    const volumeRe =
      /wnfh_set_volume\s*\(\s*["'][^"']+["']\s*,\s*(?:value\s*=\s*)?(-?\d+(?:\.\d+)?)/g;
    while ((match = volumeRe.exec(code)) !== null) {
      const volume = Number(match[1]);
      if (volume < 0 || volume > 1) {
        addIssue(
          lineNo,
          "warning",
          "volume_out_of_range",
          "wnfh_set_volume",
          `Громкость вне рекомендуемого диапазона 0.0–1.0: ${match[1]}.`,
          "Код не ограничивает значение; используйте диапазон 0.0–1.0 осознанно.",
          stripped,
        );
      }
    }

    if (choiceIds.length) {
      const choiceRe =
        /wnfh_Data\.getChoice_result_(?:number|text)\s*\(\s*(["'])([^"']+)\1/g;
      while ((match = choiceRe.exec(code)) !== null) {
        if (!choiceIds.includes(match[2])) {
          addIssue(
            lineNo,
            "warning",
            "unknown_choice_id",
            "getChoice_result_number",
            `ID выбора "${match[2]}" не найден в текущей схеме.`,
            "Проверьте ID в метаданных вызова wnfh_choice или в СхемМастере.",
            stripped,
          );
        }
      }
      const titleRe = /wnfh_Data\.getChoice_text\s*\(\s*(["'])([^"']+)\1/g;
      while ((match = titleRe.exec(code)) !== null) {
        if (!choiceIds.includes(match[2])) {
          addIssue(
            lineNo,
            "warning",
            "unknown_choice_id",
            "wnfh_Data.getChoice_text",
            `ID выбора "${match[2]}" не найден в текущей схеме.`,
            "Проверьте ID в метаданных вызова wnfh_choice или в СхемМастере.",
            stripped,
          );
        }
      }
    }

    if (/wnfh_Data\.FlagSet\s*\([^\n]*\)\s*==/.test(code)) {
      addIssue(
        lineNo,
        "warning",
        "flagset_comparison",
        "wnfh_Data.FlagSet",
        "Результат FlagSet сравнивается с помощью ==.",
        'Сравнение ничего не меняет. Для установки оставьте $ wnfh_Data.FlagSet("флаг"), для проверки используйте FlagGet.',
        stripped,
      );
    }
  }

  return issues;
}
