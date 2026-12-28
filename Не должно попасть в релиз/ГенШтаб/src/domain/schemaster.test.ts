import { describe, expect, it } from "vitest";
import type {
  SchemeDocument,
  SchemasterStatus,
} from "../../shared/api";
import {
  canonicalEdgeId,
  daysWithNodes,
  ensureOverrides,
  flagText,
  geometryKey,
  isBakedCurrent,
  isSourceStale,
  makeManualEdge,
  nodeTypeLabel,
  nodesForDay,
  optionEffectText,
  shortText,
  sourceIsGrouped,
  validateNewEdge,
} from "./schemaster";

function document(): SchemeDocument {
  return {
    source: { fingerprint: "abc" },
    days: { "7": true, "8": true },
    characters: {
      kat: { name: "Катя", color: "#ff0000" },
      un: { name: "Лена", color: "#00ff00" },
    },
    nodes: {
      a: {
        id: "a",
        type: "choice",
        day: 8,
        title: "Выбор",
        branching: false,
        options: [
          {
            key: "one",
            title: "Первый",
            influence: { kat: 2, un: -1 },
            flags: { met_kat: true },
          },
        ],
      },
      b: { id: "b", type: "flag", day: 8, title: "Флаг", flag: "met_kat" },
      c: { id: "c", type: "points", day: 7, title: "Очки", hidden: true },
    },
    edges: {},
    layouts: {},
  };
}

function status(overrides: Partial<SchemasterStatus> = {}): SchemasterStatus {
  return {
    workspace: "workspace",
    mod_dir: "mod",
    project_path: "project.json",
    baked_path: "wnfh_scheme.json",
    project_exists: true,
    baked_exists: true,
    source_fingerprint: "abc",
    project_fingerprint: "abc",
    source_stale: false,
    fingerprint_error: "",
    baked: null,
    baked_stale: false,
    baked_matches_project: true,
    ...overrides,
  };
}

describe("правила СхемМастера", () => {
  it("строит канонические ID и ключи геометрии", () => {
    expect(canonicalEdgeId("a", null, "b")).toBe("edge|a|-|b");
    expect(canonicalEdgeId("a", "one", "b")).toBe("edge|a|one|b");
    expect(geometryKey({ from: "a", to: "b", option: null }, false)).toBe(
      "e|a|-|b",
    );
    expect(geometryKey({ from: "a", to: "b", option: "one" }, false)).toBe(
      "e|a|one|b",
    );
    expect(geometryKey({ from: "a", to: "b", option: "one" }, true)).toBe(
      "g|a|b",
    );
  });

  it("находит дни и блоки, различает локальный выбор", () => {
    const schema = document();
    expect(daysWithNodes(schema)).toEqual([7, 8]);
    expect(nodesForDay(schema, 8).map((node) => node.id)).toEqual(["a", "b"]);
    expect(sourceIsGrouped(schema.nodes.a)).toBe(true);
    expect(sourceIsGrouped(schema.nodes.b)).toBe(false);
    expect(nodeTypeLabel(schema.nodes.a)).toBe("ВЫБОР (ЛОКАЛЬНЫЙ)");
    expect(nodeTypeLabel(schema.nodes.b)).toBe("ФЛАГ");
    expect(shortText("abcdefghij", 7)).toBe("abcd...");
  });

  it("не пропускает связь блока с самим собой, между днями и через скрытый блок", () => {
    const schema = document();
    expect(validateNewEdge(schema, "a", "a")).toContain("сам с собой");
    expect(validateNewEdge(schema, "a", "c")).toContain("одного дня");
    schema.nodes.b.hidden = true;
    expect(validateNewEdge(schema, "a", "b")).toContain("скрытый блок");
    schema.nodes.b.hidden = false;
    expect(validateNewEdge(schema, "a", "b")).toBe("");
    expect(validateNewEdge(schema, "a", "missing")).toContain("существующие");
  });

  it("создаёт ручную связь и объясняет эффект варианта", () => {
    const schema = document();
    const edge = makeManualEdge(schema, "a", "b", "one", 3);
    expect(edge).toMatchObject({
      id: "edge|a|one|b",
      from: "a",
      to: "b",
      option: "one",
      day: 8,
      order: 3,
      manual: true,
      collapsed_from: [],
      replaces: [],
    });
    expect(
      optionEffectText(schema, schema.nodes.a?.options?.[0]),
    ).toBe("Катя +2, Лена -1  Флаг: met_kat=Да");
    expect(flagText(false)).toBe("Нет");
    expect(flagText("miku")).toBe("miku");
  });

  it("достраивает ручные правки и оценивает актуальность схемы", () => {
    const schema = document();
    const overrides = ensureOverrides(schema);
    expect(overrides.hidden_nodes).toEqual([]);
    expect(ensureOverrides(schema)).toBe(overrides);

    expect(isSourceStale(schema, status())).toBe(false);
    expect(
      isSourceStale(schema, status({ source_fingerprint: "changed" })),
    ).toBe(true);
    expect(isBakedCurrent(status(), false, false)).toBe(true);
    expect(isBakedCurrent(status(), false, true)).toBe(false);
    expect(
      isBakedCurrent(status({ baked_matches_project: false }), false, false),
    ).toBe(false);
  });
});
