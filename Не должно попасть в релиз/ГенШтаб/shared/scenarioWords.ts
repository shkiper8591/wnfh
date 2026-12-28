import type { ScenarioWord } from "./api";

/**
 * Извлекает все ASCII-идентификаторы из текста .rpy: имена переменных,
 * изображений, меток, функций и т. п. Это обычное словарное дополнение
 * «по словам, которые уже встречались в сценариях».
 */
export function extractScenarioWords(
  file: string,
  content: string,
): ScenarioWord[] {
  const text = content.replace(/\r\n?/g, "\n");
  const words = new Map<string, { count: number; line: number }>();
  const matcher = /[A-Za-z_][A-Za-z0-9_]*/g;
  let line = 1;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = matcher.exec(text)) !== null) {
    for (let index = lastIndex; index < match.index; index += 1) {
      if (text.charCodeAt(index) === 10) line += 1;
    }
    lastIndex = match.index;
    const word = match[0];
    if (word.length < 2) continue;
    const existing = words.get(word);
    if (existing) {
      existing.count += 1;
    } else {
      words.set(word, { count: 1, line });
    }
  }

  const result: ScenarioWord[] = [];
  for (const [word, info] of words) {
    result.push({ word, count: info.count, file, line: info.line });
  }
  return result;
}

/** Объединяет словари разных файлов, суммируя счётчики вхождений. */
export function mergeScenarioWords(entries: ScenarioWord[]): ScenarioWord[] {
  const merged = new Map<string, ScenarioWord>();
  for (const entry of entries) {
    const existing = merged.get(entry.word);
    if (existing) {
      existing.count += entry.count;
    } else {
      merged.set(entry.word, { ...entry });
    }
  }
  return [...merged.values()];
}
