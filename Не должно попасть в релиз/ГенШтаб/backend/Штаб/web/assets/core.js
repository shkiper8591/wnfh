/* Чистые функции Штаба: генератор вызова и проверка фрагмента.
 * Файл используется и в браузере, и в Node-тестах. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.HubCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInline(value) {
    const escaped = escapeHtml(value);
    return escaped
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function normalizeSearch(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/\s+/g, " ")
      .trim();
  }

  function pythonString(value) {
    return JSON.stringify(String(value === null || value === undefined ? "" : value));
  }

  function parseNumber(raw, param) {
    const label = param.name;
    const text = String(raw === null || raw === undefined ? "" : raw).trim().replace(",", ".");
    if (!text) {
      return { error: "Заполните поле «" + label + "»." };
    }
    const number = Number(text);
    if (!isFinite(number)) {
      return { error: "Поле «" + label + "» должно быть числом." };
    }
    if ((param.control === "int" || param.control === "spd_number") && !Number.isInteger(number)) {
      return { error: "Поле «" + label + "» должно быть целым числом." };
    }
    if (param.control === "spd_number" && number <= 0) {
      return { error: "Скорость печати должна быть положительным целым числом или False." };
    }
    if (param.min !== undefined && param.min !== null && number < Number(param.min)) {
      return { error: "Поле «" + label + "» должно быть не меньше " + param.min + "." };
    }
    if (param.max !== undefined && param.max !== null && number > Number(param.max)) {
      return { error: "Поле «" + label + "» должно быть не больше " + param.max + "." };
    }
    return { code: String(number) };
  }

  function defaultValueFor(param) {
    if (param.control === "dict_points") {
      const rows = Array.isArray(param.sample) ? param.sample : [];
      return rows.map(function (row) {
        return { key: String(row.key || ""), value: String(row.value === undefined ? "" : row.value) };
      });
    }
    if (param.control === "flag_value") {
      if (typeof param.default === "boolean") {
        return { kind: "bool", value: param.default };
      }
      return { kind: "string", value: String(param.default === null || param.default === undefined ? "" : param.default) };
    }
    if (param.control === "list_expr") {
      return Array.isArray(param.sample) ? param.sample.join("\n") : "";
    }
    if (param.control === "spd_number") {
      if (param.default === false) return "False";
      if (param.default !== null && param.default !== undefined) return String(param.default);
      return param.sample !== undefined ? String(param.sample) : "False";
    }
    if (param.required) {
      if (param.sample !== undefined && param.sample !== null) return String(param.sample);
      return "";
    }
    if (param.default === null || param.default === undefined) {
      return "";
    }
    return String(param.default);
  }

  function initialValues(entry) {
    const values = {};
    (entry.params || []).forEach(function (param) {
      values[param.name] = defaultValueFor(param);
    });
    return values;
  }

  function isBlank(value) {
    return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
  }

  function isDefaultValue(param, value) {
    if (param.control === "flag_value") {
      if (typeof param.default === "boolean") {
        return value && value.kind === "bool" && Boolean(value.value) === param.default;
      }
      return value && value.kind === "string" && String(value.value === undefined ? "" : value.value) === String(param.default === null || param.default === undefined ? "" : param.default);
    }
    if (param.control === "spd_number") {
      if (param.default === false) {
        return String(value === undefined || value === null ? "" : value).trim().toLowerCase() === "false";
      }
      return isFinite(Number(value)) && Number(value) === Number(param.default);
    }
    if (param.control === "number" || param.control === "float" || param.control === "int") {
      if (isBlank(value)) return false;
      const number = Number(String(value).replace(",", "."));
      return isFinite(number) && param.default !== null && param.default !== undefined && number === Number(param.default);
    }
    if (param.default === null || param.default === undefined) {
      return isBlank(value);
    }
    return String(value === null || value === undefined ? "" : value) === String(param.default);
  }

  function valueToCode(param, value) {
    const control = param.control || "string";
    const label = "«" + param.name + "»";

    if (control === "string" || control === "text_opt" || control === "enum_string") {
      if (isBlank(value)) {
        return { error: "Заполните обязательное поле " + label + "." };
      }
      return { code: pythonString(value) };
    }
    if (control === "number" || control === "float" || control === "int") {
      return parseNumber(value, param);
    }
    if (control === "enum_raw" || control === "transition") {
      const text = String(value === null || value === undefined ? "" : value).trim();
      if (!text) {
        return { error: "Заполните поле " + label + "." };
      }
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(text)) {
        return { error: "Поле " + label + " ожидает идентификатор без кавычек, например nvl или dissolve." };
      }
      return { code: text };
    }
    if (control === "spd_number") {
      const text = String(value === null || value === undefined ? "" : value).trim();
      if (/^false$/i.test(text)) {
        return { code: "False" };
      }
      return parseNumber(text, param);
    }
    if (control === "flag_value") {
      if (!value || typeof value !== "object") {
        return { error: "Выберите значение флага." };
      }
      if (value.kind === "bool") {
        return { code: value.value ? "True" : "False" };
      }
      if (value.kind === "string") {
        return { code: pythonString(value.value === null || value === undefined ? "" : value.value) };
      }
      return { error: "Неизвестный вид значения флага." };
    }
    if (control === "list_expr") {
      const lines = String(value === null || value === undefined ? "" : value)
        .split(/\r?\n/)
        .map(function (line) { return line.trim(); })
        .filter(Boolean);
      if (!lines.length) {
        return { error: "Добавьте хотя бы один элемент списка — по одному выражению на строку." };
      }
      return { code: "[" + lines.join(", ") + "]" };
    }
    if (control === "dict_points") {
      const rows = Array.isArray(value) ? value : [];
      if (!rows.length) {
        return { error: "Добавьте хотя бы одну пару «тег — очки»." };
      }
      const seen = {};
      const parts = [];
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index] || {};
        const key = String(row.key || "").trim();
        if (!key) {
          return { error: "У строки " + (index + 1) + " не выбран тег персонажа." };
        }
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
          return { error: "Тег «" + key + "» выглядит недопустимо." };
        }
        if (seen[key]) {
          return { error: "Тег «" + key + "» повторяется. Оставьте одну строку на персонажа." };
        }
        seen[key] = true;
        const numberResult = parseNumber(row.value, { name: "очки для " + key, control: "number" });
        if (numberResult.error) return numberResult;
        parts.push(pythonString(key) + ": " + numberResult.code);
      }
      return { code: "{" + parts.join(", ") + "}" };
    }
    return { error: "Неизвестный тип поля " + label + "." };
  }

  function buildCall(entry, values, options) {
    const opts = options || {};
    const state = values || {};
    const showAll = Boolean(opts.showAll);
    const requestedFormat = opts.format || entry.format || "statement";
    const params = entry.params || [];
    const positional = [];
    const named = [];
    const errors = {};
    let firstError = null;
    let firstErrorParam = null;

    function rememberError(param, message) {
      errors[param.name] = message;
      if (!firstError) {
        firstError = message;
        firstErrorParam = param.name;
      }
    }

    params.forEach(function (param) {
      const value = state[param.name];
      if (param.required) {
        const result = valueToCode(param, value);
        if (result.error) {
          rememberError(param, result.error);
        } else {
          positional.push(result.code);
        }
        return;
      }

      const optionalDefaultNone = param.default === null || param.default === undefined;
      if (optionalDefaultNone && isBlank(value)) {
        return;
      }
      if (!showAll && isDefaultValue(param, value)) {
        return;
      }
      if (isBlank(value) && !(param.control === "flag_value")) {
        rememberError(param, "Поле «" + param.name + "» пустое. Укажите значение или верните значение по умолчанию.");
        return;
      }
      const result = valueToCode(param, value);
      if (result.error) {
        rememberError(param, result.error);
      } else {
        named.push(param.name + "=" + result.code);
      }
    });

    if (firstError) {
      return { ok: false, error: firstError, errorParam: firstErrorParam, errors: errors };
    }

    const args = positional.concat(named).join(", ");
    const callName = entry.call_name || entry.qualified || entry.title;
    let code;
    if (entry.kind === "screen") {
      code = "call screen " + callName + "(" + args + ")";
    } else {
      const format = requestedFormat === "expression" && entry.format === "expression" ? "expression" : "statement";
      code = (format === "statement" ? "$ " : "") + callName + "(" + args + ")";
    }
    return { ok: true, code: code, errors: {}, format: entry.kind === "screen" ? "screen" : (requestedFormat === "expression" && entry.format === "expression" ? "expression" : "statement") };
  }

  /* ---------- Проверка фрагментов ---------- */

  function stripComment(line) {
    let quote = null;
    let escaped = false;
    for (let index = 0; index < line.length; index += 1) {
      const char = line.charAt(index);
      if (quote) {
        if (escaped) {
          escaped = false;
        } else if (char === "\\") {
          escaped = true;
        } else if (char === quote) {
          quote = null;
        }
      } else if (char === "'" || char === '"') {
        quote = char;
      } else if (char === "#") {
        return line.slice(0, index);
      }
    }
    return line;
  }

  function nextTripleState(line, current) {
    let state = current;
    let index = 0;
    while (index < line.length - 2) {
      let found = null;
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

  function analyzeSnippet(text, catalog) {
    const cat = catalog || {};
    const timeValues = cat.time_values || ["day", "sunset", "night", "rain", "prologue"];
    const channels = cat.channels || ["sound", "sound2", "sound3", "sound_loop", "sound_loop2", "sound_loop3", "ambience", "ambience_2", "music"];
    const achievementKeys = cat.achievement_keys || [];
    const choiceIds = cat.choice_ids || [];
    const documented = {};
    (cat.documented || []).forEach(function (entry) {
      if (!entry) return;
      const name = entry.call_name || entry.name;
      if (name) documented[name] = entry;
    });

    const issues = [];
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    let triple = null;
    let pythonIndent = null;

    function addIssue(lineNo, severity, codeId, func, message, hint, excerpt) {
      issues.push({
        line: lineNo,
        severity: severity,
        code: codeId,
        function: func,
        message: message,
        hint: hint,
        excerpt: String(excerpt || "").slice(0, 180)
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

      const dollarScreen = /\$\s*call\s+screen\s+wnfh_time_skip\s*\(/.test(code);
      if (dollarScreen) {
        addIssue(lineNo, "error", "screen_with_dollar", "wnfh_time_skip", "Экран таймскипа вызван с $.", "Уберите $ и используйте: call screen wnfh_time_skip(...).", stripped);
      }
      const screenAsFunction = /(?:^|[^\w.])\$?\s*wnfh_time_skip\s*\(/.test(code);
      if (screenAsFunction && !/call\s+screen\s+wnfh_time_skip\s*\(/.test(code) && !/^\s*screen\s+wnfh_time_skip\b/.test(code) && !/^\s*def\s+wnfh_time_skip\b/.test(code)) {
        addIssue(lineNo, "error", "screen_as_function", "wnfh_time_skip", "wnfh_time_skip вызван как Python-функция.", "Таймскип вызывается только как экран: call screen wnfh_time_skip(...).", stripped);
      }

      if (pythonIndent === null) {
        const direct = /^(wnfh_Data\.[A-Za-z_]\w*|wnfh_[A-Za-z_]\w*|nvl_clear)\s*\(/.exec(stripped);
        if (direct) {
          const entry = documented[direct[1]];
          if (entry && entry.kind !== "screen") {
            addIssue(lineNo, "error", "missing_dollar", direct[1], "Вызов функции Python начинается без $.", "Поставьте $ перед вызовом: $ " + direct[1] + "(...).", stripped);
          }
        }
      }

      let match;
      const timeRe = /(?:^|[^\w.])wnfh_set_time\s*\(\s*(?:time_of_day\s*=\s*)?(["'])(.*?)\1/g;
      while ((match = timeRe.exec(code)) !== null) {
        if (timeValues.indexOf(match[2]) === -1) {
          addIssue(lineNo, "error", "invalid_time", "wnfh_set_time", "Недопустимое значение времени суток: \"" + match[2] + "\".", "Допустимы только: " + timeValues.map(function (v) { return '"' + v + '"'; }).join(", ") + ".", stripped);
        }
      }

      const modeRe = /(?:^|[^\w.])wnfh_set_mode\s*\(\s*(["'])(.*?)\1/g;
      while ((match = modeRe.exec(code)) !== null) {
        addIssue(lineNo, "error", "mode_as_string", "wnfh_set_mode", "Режим передан строкой: \"" + match[2] + "\".", "Используйте идентификаторы adv или nvl без кавычек: $ wnfh_set_mode(nvl).", stripped);
      }

      const achievementRe = /wnfh_Data\.get_achievement\s*\(\s*(["'])([^"']+)\1/g;
      while ((match = achievementRe.exec(code)) !== null) {
        if (achievementKeys.indexOf(match[2]) === -1) {
          addIssue(lineNo, "error", "unknown_achievement", "wnfh_Data.get_achievement", "Достижение \"" + match[2] + "\" не найдено в wnfh_ach_list.", "Сверьте ключ со списком wnfh_ach_list в scripts/config/wnfh_lists.rpy.", stripped);
        }
      }
      if (/(?:^|[^\w.])wnfh_get_achievement\s*\(/.test(code) && !/def\s+wnfh_get_achievement/.test(code)) {
        addIssue(lineNo, "error", "legacy_achievement_call", "wnfh_Data.get_achievement", "Встретился вызов устаревшего имени wnfh_get_achievement.", "В основном сценарии используйте $ wnfh_Data.get_achievement(\"ключ\").", stripped);
      }

      if (/wnfh_play_random\s*\(\s*["']/.test(code)) {
        addIssue(lineNo, "error", "random_without_list", "wnfh_play_random", "В wnfh_play_random передана строка вместо списка.", "Передайте список: $ wnfh_play_random([wnfh_sfx_list[\"meow1\"], wnfh_sfx_list[\"meow2\"]]).", stripped);
      }
      if (/wnfh_Data\.AddLove_points\s*\(\s*["'\[]/.test(code)) {
        addIssue(lineNo, "error", "love_points_not_dict", "wnfh_Data.AddLove_points", "В AddLove_points передан не словарь.", "Используйте фигурные скобки и пары «тег: число»: $ wnfh_Data.AddLove_points({\"kat\": 1}).", stripped);
      }
      if (/wnfh_Data\.getChoice_result_points\s*\(/.test(code)) {
        addIssue(lineNo, "error", "legacy_points_method", "wnfh_Data.getChoice_result_points", "Вызван нерабочий унаследованный метод getChoice_result_points.", "В текущем коде он всегда выбрасывает исключение. Для суммы используйте getChoice_points_sum.", stripped);
      }

      const channelRe = /(?:^|[^\w.])wnfh_set_volume\s*\(\s*(["'])([^"']*)\1/g;
      while ((match = channelRe.exec(code)) !== null) {
        if (channels.indexOf(match[2]) === -1) {
          addIssue(lineNo, "error", "unknown_channel", "wnfh_set_volume", "Неизвестный аудиоканал: \"" + match[2] + "\".", "Допустимые каналы: " + channels.join(", ") + ".", stripped);
        }
      }
      const volumeRe = /wnfh_set_volume\s*\(\s*["'][^"']+["']\s*,\s*(?:value\s*=\s*)?(-?\d+(?:\.\d+)?)/g;
      while ((match = volumeRe.exec(code)) !== null) {
        const volume = Number(match[1]);
        if (volume < 0 || volume > 1) {
          addIssue(lineNo, "warning", "volume_out_of_range", "wnfh_set_volume", "Громкость вне рекомендуемого диапазона 0.0–1.0: " + match[1] + ".", "Код не ограничивает значение; используйте диапазон 0.0–1.0 осознанно.", stripped);
        }
      }

      if (choiceIds.length) {
        const choiceRe = /wnfh_Data\.getChoice_result_(?:number|text)\s*\(\s*(["'])([^"']+)\1/g;
        while ((match = choiceRe.exec(code)) !== null) {
          if (choiceIds.indexOf(match[2]) === -1) {
            addIssue(lineNo, "warning", "unknown_choice_id", "getChoice_result_number", "ID выбора \"" + match[2] + "\" не найден в текущей схеме.", "Проверьте ID в метаданных вызова wnfh_choice или в СхемМастере.", stripped);
          }
        }
        const titleRe = /wnfh_Data\.getChoice_text\s*\(\s*(["'])([^"']+)\1/g;
        while ((match = titleRe.exec(code)) !== null) {
          if (choiceIds.indexOf(match[2]) === -1) {
            addIssue(lineNo, "warning", "unknown_choice_id", "wnfh_Data.getChoice_text", "ID выбора \"" + match[2] + "\" не найден в текущей схеме.", "Проверьте ID в метаданных вызова wnfh_choice или в СхемМастере.", stripped);
          }
        }
      }

      if (/wnfh_Data\.FlagSet\s*\([^\n]*\)\s*==/.test(code)) {
        addIssue(lineNo, "warning", "flagset_comparison", "wnfh_Data.FlagSet", "Результат FlagSet сравнивается с помощью ==.", "Сравнение ничего не меняет. Для установки оставьте $ wnfh_Data.FlagSet(\"флаг\"), для проверки используйте FlagGet.", stripped);
      }
    }

    return issues;
  }

  return {
    escapeHtml: escapeHtml,
    formatInline: formatInline,
    normalizeSearch: normalizeSearch,
    pythonString: pythonString,
    initialValues: initialValues,
    buildCall: buildCall,
    analyzeSnippet: analyzeSnippet
  };
});
