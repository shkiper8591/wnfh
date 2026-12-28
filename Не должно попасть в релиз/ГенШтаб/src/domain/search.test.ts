import { describe, expect, it } from "vitest";
import { buildSearchText, matchesTerms, normalizeSearch, splitTerms } from "./search";
import { schemeHealth } from "./scheme";
import type { KnowledgeEntry, SchemeStatus } from "../../shared/api";

const baseEntry: KnowledgeEntry = {
  type: "article",
  id: "demo",
  category: "rules",
  title: "Правила вызова",
  summary: "Про $ и кавычки",
  tags: ["python"],
  blocks: [{ kind: "p", text: "Нужен знак $." }],
};

describe("поиск по базе знаний", () => {
  it("нормализует регистр, ё и пробелы", () => {
    expect(normalizeSearch("  Ёлка   и   КОД ")).toBe("елка и код");
    expect(splitTerms("  Ёлка   и КОД ")).toEqual(["елка", "и", "код"]);
  });

  it("ищет по всем полям и требует все слова", () => {
    const text = buildSearchText(baseEntry, "Старт");
    expect(matchesTerms(text, ["старт", "кавычки", "rules"])).toBe(true);
    expect(matchesTerms(text, ["старт", "неизвестное"])).toBe(false);
  });
});

const validStatus: SchemeStatus = {
  project_exists: true,
  baked_exists: true,
  source_stale: false,
  baked_stale: false,
  baked_matches_project: true,
  fingerprint_error: "",
  project_path: "",
  baked_path: "",
  baked: null,
  generated_at: null,
  nodes: 1,
  edges: 0,
  days: [0],
  days_count: 1,
  choice_ids: [],
};

describe("состояние схемы", () => {
  it("актуальна только когда всё совпадает", () => {
    expect(schemeHealth(validStatus).tone).toBe("success");
  });

  it("предлагает действие для каждого расхождения", () => {
    expect(schemeHealth({ ...validStatus, project_exists: false }).label).toBe(
      "Проекта ещё нет",
    );
    expect(schemeHealth({ ...validStatus, source_stale: true }).label).toBe(
      "Сценарии изменились",
    );
    expect(schemeHealth({ ...validStatus, baked_exists: false }).label).toBe(
      "Схема не запечена",
    );
    expect(
      schemeHealth({ ...validStatus, baked_matches_project: false }).label,
    ).toBe("Запечённая схема устарела");
  });
});
