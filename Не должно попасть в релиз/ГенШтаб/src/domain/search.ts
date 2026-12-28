import type { KnowledgeEntry } from "../../shared/api";

export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitTerms(query: string): string[] {
  const normalized = normalizeSearch(query);
  return normalized ? normalized.split(" ") : [];
}

/** В индекс попадает весь JSON записи: заголовок, теги, примеры, параметры и текст. */
export function buildSearchText(
  entry: KnowledgeEntry,
  categoryTitle: string,
): string {
  return normalizeSearch(`${categoryTitle} ${JSON.stringify(entry)}`);
}

export function matchesTerms(searchText: string, terms: string[]): boolean {
  return terms.every((term) => searchText.includes(term));
}
