import type {
  SchemeDocument,
  SchemeEdge,
  SchemeIssue,
  SchemeNode,
  SchemeOffset,
  SchemeOption,
  SchemeOverrides,
  SchemasterStatus,
} from "../../shared/api";

export const NODE_TYPE_LABELS: Record<string, string> = {
  choice: "ВЫБОР",
  flag: "ФЛАГ",
  points: "ОТНОШЕНИЯ",
};

export function dayTitle(day: number | string): string {
  const value = Number(day);
  return value === 0 ? "Пролог" : `День ${value}`;
}

export function shortText(text: unknown, limit: number): string {
  const value = String(text ?? "");
  if (value.length <= limit) return value;
  if (limit <= 3) return value.slice(0, limit);
  return `${value.slice(0, limit - 3).replace(/\s+$/, "")}...`;
}

export function optionToken(option: string | null | undefined): string {
  return option === null || option === undefined ? "-" : String(option);
}

export function canonicalEdgeId(
  from: string,
  option: string | null | undefined,
  to: string,
): string {
  return `edge|${from}|${optionToken(option)}|${to}`;
}

export function sourceIsGrouped(
  node: Pick<SchemeNode, "type" | "branching"> | undefined,
): boolean {
  return Boolean(node && node.type === "choice" && node.branching === false);
}

export function geometryKey(
  edge: Pick<SchemeEdge, "from" | "to" | "option">,
  grouped: boolean,
): string {
  return grouped
    ? `g|${edge.from}|${edge.to}`
    : `e|${edge.from}|${optionToken(edge.option)}|${edge.to}`;
}

export function emptyOverrides(): SchemeOverrides {
  return {
    positions: {},
    hidden_nodes: [],
    titles: {},
    deleted_edges: [],
    manual_edges: {},
    offsets: {},
  };
}

/**
 * Достраивает ручные правки в документе. Возвращает тот же объект,
 * поэтому вызывать нужно только для копии схемы, которую редактируем.
 */
export function ensureOverrides(schema: SchemeDocument): SchemeOverrides {
  if (!schema.overrides || typeof schema.overrides !== "object") {
    schema.overrides = emptyOverrides();
  }
  const overrides = schema.overrides;
  if (!overrides.positions) overrides.positions = {};
  if (!Array.isArray(overrides.hidden_nodes)) overrides.hidden_nodes = [];
  if (!overrides.titles) overrides.titles = {};
  if (!Array.isArray(overrides.deleted_edges)) overrides.deleted_edges = [];
  if (!overrides.manual_edges) overrides.manual_edges = {};
  if (!overrides.offsets) overrides.offsets = {};
  return overrides as SchemeOverrides;
}

export function cloneDocument<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function characterInfo(
  schema: SchemeDocument,
  tag: string,
): { name: string; color: string } {
  const info = schema.characters?.[tag];
  return {
    name: info?.name || tag,
    color: info?.color || "#d8d8d8",
  };
}

export function characterKeyOrder(
  schema: SchemeDocument,
  influence: Record<string, number>,
): string[] {
  const chars = schema.characters ?? {};
  const known = Object.keys(chars).filter((key) =>
    Object.prototype.hasOwnProperty.call(influence, key),
  );
  const extras = Object.keys(influence)
    .filter((key) => !Object.prototype.hasOwnProperty.call(chars, key))
    .sort();
  return known.concat(extras);
}

export function influenceText(
  schema: SchemeDocument,
  influence: Record<string, number> | undefined,
): string {
  if (!influence) return "Без влияния";
  const parts: string[] = [];
  for (const tag of characterKeyOrder(schema, influence)) {
    const amount = Number.parseInt(String(influence[tag]), 10);
    if (!amount) continue;
    const info = characterInfo(schema, tag);
    parts.push(`${info.name}${amount > 0 ? ` +${amount}` : ` ${amount}`}`);
  }
  return parts.length ? parts.join(", ") : "Без влияния";
}

export function flagText(value: unknown): string {
  if (value === true) return "Да";
  if (value === false) return "Нет";
  return String(value);
}

export function optionEffectText(
  schema: SchemeDocument,
  option: SchemeOption | undefined,
): string {
  const parts: string[] = [];
  const influence = option?.influence ?? {};
  if (Object.keys(influence).some((key) => Number.parseInt(String(influence[key]), 10))) {
    parts.push(influenceText(schema, influence));
  }
  const flags = option?.flags ?? {};
  if (Object.keys(flags).length) {
    const flagParts = Object.keys(flags).map(
      (key) => `${key}=${flagText(flags[key])}`,
    );
    parts.push(`Флаг: ${flagParts.join(", ")}`);
  }
  return parts.length ? parts.join("  ") : "Без влияния";
}

export function nodeTypeLabel(node: Pick<SchemeNode, "type" | "branching">): string {
  if (node.type === "choice" && node.branching === false) {
    return "ВЫБОР (ЛОКАЛЬНЫЙ)";
  }
  return NODE_TYPE_LABELS[node.type] ?? "СОБЫТИЕ";
}

export function nodeSourceText(node: SchemeNode): string {
  if (node.file_name) {
    return `${node.file_name}${node.line ? `:${node.line}` : ""}`;
  }
  return node.file || "—";
}

export function daysWithNodes(schema: SchemeDocument): number[] {
  const days = new Set<number>();
  for (const key of Object.keys(schema.days ?? {})) {
    const day = Number.parseInt(key, 10);
    if (!Number.isNaN(day)) days.add(day);
  }
  for (const node of Object.values(schema.nodes)) {
    const day = Number.parseInt(String(node.day), 10);
    if (!Number.isNaN(day)) days.add(day);
  }
  return [...days]
    .filter((day) => Object.values(schema.nodes).some((node) => Number(node.day) === day))
    .sort((a, b) => a - b);
}

export function nodesForDay(schema: SchemeDocument, day: number): SchemeNode[] {
  return Object.values(schema.nodes)
    .filter((node) => Number(node.day) === Number(day))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function edgesForDay(schema: SchemeDocument, day: number): SchemeEdge[] {
  return Object.values(schema.edges)
    .filter((edge) => Number(edge.day) === Number(day))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function visibleEdgeCount(
  schema: SchemeDocument,
  edges: SchemeEdge[],
): number {
  return edges.filter((edge) => {
    const source = schema.nodes[edge.from];
    const target = schema.nodes[edge.to];
    return Boolean(source && target && !source.hidden && !target.hidden);
  }).length;
}

export function validateNewEdge(
  schema: SchemeDocument,
  from: string,
  to: string,
): string {
  const source = schema.nodes[from];
  const target = schema.nodes[to];
  if (!source || !target) return "Выберите существующие блоки.";
  if (from === to) return "Нельзя соединить блок сам с собой.";
  if (Number(source.day) !== Number(target.day)) {
    return "Оба блока должны быть из одного дня.";
  }
  if (source.hidden || target.hidden) {
    return "Нельзя добавить стрелку через скрытый блок. Сначала покажите его.";
  }
  return "";
}

export function maxEdgeOrder(schema: SchemeDocument): number {
  let max = 0;
  for (const edge of Object.values(schema.edges)) {
    if ((edge.order ?? 0) > max) max = edge.order ?? 0;
  }
  return max;
}

export function makeManualEdge(
  schema: SchemeDocument,
  from: string,
  to: string,
  option: string | null,
  order: number,
  replaces: string[] = [],
): SchemeEdge {
  return {
    id: canonicalEdgeId(from, option, to),
    from,
    to,
    option: option === null || option === undefined ? null : String(option),
    day: Number(schema.nodes[from]?.day),
    order,
    manual: true,
    collapsed_from: [],
    replaces,
  };
}

/** Позиция блока из раскладки дня с учётом ручной правки. */
export function nodePosition(
  schema: SchemeDocument,
  day: number,
  nodeId: string,
): SchemeOffset | null {
  const rect = schema.layouts[String(day)]?.nodes?.[nodeId];
  return rect ? { x: rect.x, y: rect.y } : null;
}

export function sortedIssues(issues: SchemeIssue[] | undefined): SchemeIssue[] {
  const order: Record<string, number> = { error: 0, warning: 1 };
  return [...(issues ?? [])].sort(
    (a, b) => (order[a.level] ?? 9) - (order[b.level] ?? 9),
  );
}

export function isSourceStale(
  schema: SchemeDocument | null,
  status: SchemasterStatus | null,
): boolean {
  if (!status) return false;
  if (schema?.source?.fingerprint && status.source_fingerprint) {
    return schema.source.fingerprint !== status.source_fingerprint;
  }
  return Boolean(status.source_stale);
}

export function isBakedCurrent(
  status: SchemasterStatus | null,
  stale: boolean,
  dirty: boolean,
): boolean {
  return Boolean(
    status &&
      !dirty &&
      status.baked_exists &&
      status.baked_matches_project &&
      !stale,
  );
}
