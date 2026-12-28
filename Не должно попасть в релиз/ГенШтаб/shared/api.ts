export type Severity = "error" | "warning" | "info";

export type FunctionKind = "python" | "screen" | "renpy";
export type FunctionFormat = "statement" | "expression" | "screen";
export type ParamControl =
  | "string"
  | "text_opt"
  | "enum_string"
  | "number"
  | "float"
  | "int"
  | "spd_number"
  | "enum_raw"
  | "transition"
  | "flag_value"
  | "list_expr"
  | "dict_points";

export type ScalarDefault = string | number | boolean | null;
export type DictPointSample = { key: string; value: string | number };
export type ParamSample = ScalarDefault | string[] | DictPointSample[];

export interface ParamDef {
  name: string;
  type: string;
  type_label: string;
  required: boolean;
  default?: ScalarDefault;
  default_label?: string;
  description: string;
  control: ParamControl;
  min?: number;
  max?: number;
  step?: number;
  sample?: ParamSample;
  options?: string[];
}

export interface Example {
  code: string;
  caption?: string;
}

export interface SourceRef {
  path: string;
  line: number;
}

export interface FunctionEntry {
  type: "function";
  id: string;
  category: string;
  title: string;
  qualified: string;
  kind: FunctionKind;
  call_name: string;
  signature: string;
  format: FunctionFormat;
  summary: string;
  description: string;
  params: ParamDef[];
  returns?: string;
  examples: Example[];
  notes: string[];
  tags: string[];
  source: SourceRef;
}

export interface ArticleBlockBase {
  kind: "p" | "h" | "list" | "code" | "callout" | "table";
}

export type ArticleBlock =
  | (ArticleBlockBase & { kind: "p" | "h"; text: string })
  | (ArticleBlockBase & { kind: "list"; items: string[] })
  | (ArticleBlockBase & { kind: "code"; caption?: string; code: string })
  | (ArticleBlockBase & {
      kind: "callout";
      tone: "info" | "warning";
      title?: string;
      text: string;
    })
  | (ArticleBlockBase & { kind: "table"; headers: string[]; rows: string[][] });

export interface ArticleEntry {
  type: "article";
  id: string;
  category: string;
  title: string;
  summary: string;
  tags: string[];
  blocks: ArticleBlock[];
}

export type KnowledgeEntry = FunctionEntry | ArticleEntry;

export interface Category {
  id: string;
  title: string;
  description: string;
  accent: string;
}

export interface KnowledgeDocument {
  version: string;
  title: string;
  verified_at: string;
  intro: string;
  categories: Category[];
  entries: KnowledgeEntry[];
}

export interface Character {
  tag: string;
  name: string;
  color: string;
}

export interface Catalog {
  achievement_keys: string[];
  channels: string[];
  time_values: string[];
  relationship_tags: string[];
  characters: Character[];
  choice_ids: string[];
}

export interface SchemeStatus {
  project_exists: boolean;
  baked_exists: boolean;
  source_stale: boolean;
  baked_stale: boolean;
  baked_matches_project: boolean;
  fingerprint_error: string;
  project_path: string;
  baked_path: string;
  baked: unknown;
  generated_at: string | null;
  nodes: number;
  edges: number;
  days: number[];
  days_count: number;
  choice_ids: string[];
}

export interface SchemeStats {
  scheme_nodes: number;
  scheme_edges: number;
  scheme_days: number;
}

export interface HubStats extends SchemeStats {
  functions: number;
  articles: number;
  documents: number;
  categories: number;
}

export interface AuditSummary {
  total: number;
  by_severity: Record<Severity, number>;
}

export interface Bootstrap {
  app: {
    name: string;
    subtitle: string;
    version: string;
    verified_at: string;
  };
  knowledge: KnowledgeDocument;
  catalog: Catalog;
  stats: HubStats;
  schemaster: SchemeStatus;
  audit_summary: AuditSummary;
}

export interface AuditIssue {
  severity: Severity;
  code: string;
  file: string;
  line: number;
  function: string;
  message: string;
  hint: string;
  excerpt: string;
}

export interface AuditReport {
  generated_at: string;
  scope: string;
  scanned_files: number;
  scanned_lines: number;
  summary: AuditSummary;
  issues: AuditIssue[];
  usage: Record<string, number>;
  disclaimer: string;
}

export interface StatusPayload {
  schemaster: SchemeStatus;
  stats: SchemeStats;
}

/* ---------- Редактор «СхемМастера» ---------- */

export type SchemeFlagValue = boolean | string | number;
export type SchemeOption = {
  key: string;
  title: string;
  description?: string;
  target?: string;
  influence?: Record<string, number>;
  flags?: Record<string, SchemeFlagValue>;
};

export type SchemeNode = {
  id: string;
  type: "choice" | "flag" | "points" | string;
  day: number;
  title: string;
  scene?: string;
  label?: string;
  file?: string;
  file_name?: string;
  line?: number;
  choice_id?: string;
  options?: SchemeOption[];
  order?: number;
  branching?: boolean;
  flag?: string;
  value?: SchemeFlagValue;
  initiator?: string;
  influence?: Record<string, number>;
  original_title?: string;
  title_overridden?: boolean;
  hidden?: boolean;
};

export type SchemeEdge = {
  id: string;
  from: string;
  to: string;
  option: string | null;
  day: number;
  order: number;
  manual: boolean;
  collapsed_from: string[];
  replaces?: string[];
};

export type SchemeManualEdge = {
  id: string;
  from: string;
  to: string;
  option: string | null;
  day: number;
  manual: true;
  replaces: string[];
};

export type SchemeOffset = { x: number; y: number };

export type SchemeOverrides = {
  positions: Record<string, SchemeOffset>;
  hidden_nodes: string[];
  titles: Record<string, string>;
  deleted_edges: string[];
  manual_edges: Record<string, SchemeManualEdge>;
  offsets: Record<string, SchemeOffset>;
};

export type SchemeLayoutNode = {
  x: number;
  y: number;
  w: number;
  h: number;
  hidden?: boolean;
};

export type SchemePoint = [number, number];
export type SchemeSegment = [
  number,
  number,
  number,
  number,
  "h" | "v",
];

export type SchemeRoute = {
  from: string;
  to: string;
  option: string | null;
  grouped: boolean;
  source_port?: SchemePoint;
  target_port?: SchemePoint;
  segments?: SchemeSegment[];
  bridges?: number[][];
};

export type SchemeLayout = {
  day: number;
  width: number;
  height: number;
  nodes: Record<string, SchemeLayoutNode>;
  routes: SchemeRoute[];
  digest?: string;
};

export type SchemeIssue = {
  level: "error" | "warning" | string;
  message: string;
  day?: number;
};

export type SchemeReport = {
  source_changed?: boolean;
  added_nodes?: string[];
  removed_nodes?: string[];
  added_edges?: string[];
  removed_edges?: string[];
  orphan_overrides?: string[];
  days?: number[];
  node_count?: number;
  edge_count?: number;
};

export type SchemeDocument = {
  format?: string;
  schema_version?: number;
  game_version?: number;
  generator?: { name?: string; version?: string };
  generated_at?: string;
  baked_at?: string;
  source?: {
    fingerprint?: string;
    fingerprint_text?: string;
    files?: Array<{ path: string; sha256: string; size: number }>;
  };
  days?: Record<string, boolean>;
  characters?: Record<string, { name: string; color: string }>;
  nodes: Record<string, SchemeNode>;
  edges: Record<string, SchemeEdge>;
  all_edges?: Record<string, SchemeEdge>;
  layouts: Record<string, SchemeLayout>;
  overrides?: Partial<SchemeOverrides>;
  stats?: {
    days?: number;
    nodes?: number;
    visible_nodes?: number;
    edges?: number;
    files?: number;
  };
  report?: SchemeReport;
  validation?: SchemeIssue[];
};

export type SchemasterStatus = {
  workspace: string;
  mod_dir: string;
  project_path: string;
  baked_path: string;
  project_exists: boolean;
  baked_exists: boolean;
  source_fingerprint: string | null;
  project_fingerprint: string | null;
  source_stale: boolean;
  fingerprint_error: string;
  baked: {
    generated_at?: string | null;
    baked_at?: string | null;
    fingerprint?: string | null;
    schema_version?: number | null;
    game_version?: number | null;
    size?: number;
    error?: string;
  } | null;
  baked_stale: boolean;
  baked_matches_project: boolean;
};

export type SchemasterSchemaPayload = {
  schema: SchemeDocument;
  status: SchemasterStatus;
};

export type SchemasterStatusPayload = {
  status: SchemasterStatus;
};

export type SchemasterMutationPayload = {
  schema: SchemeDocument;
  status: SchemasterStatus;
  message?: string;
  report?: SchemeReport;
};

export type SchemasterRelayoutPayload = {
  layout: SchemeLayout;
  validation?: SchemeIssue[];
  positions?: Record<string, SchemeOffset>;
  offsets?: Record<string, SchemeOffset>;
};

/* ---------- Текстовый редактор сценариев ---------- */

export type ScenarioEol = "lf" | "crlf";

export interface ScenarioTreeEntry {
  type: "directory" | "file";
  name: string;
  /** Путь относительно папки scripts, всегда через «/». */
  path: string;
  children?: ScenarioTreeEntry[];
}

export interface ScenarioFilePayload {
  path: string;
  name: string;
  /** Содержимое с переводами строк, приведёнными к LF. */
  content: string;
  eol: ScenarioEol;
  bom: boolean;
  size: number;
  modified_at: number;
}

export interface ScenarioSaveRequest {
  path: string;
  content: string;
  eol: ScenarioEol;
  bom: boolean;
  /** Версия файла, открытая в редакторе; null — принудительная запись. */
  expected_modified_at: number | null;
}

export interface ScenarioSaveResult {
  status: "saved" | "conflict";
  path: string;
  size: number;
  modified_at: number;
}

export type ScenarioSymbolKind =
  | "function"
  | "class"
  | "label"
  | "screen"
  | "transform";

export interface ScenarioSymbolParam {
  name: string;
  optional: boolean;
}

export interface ScenarioSymbol {
  name: string;
  kind: ScenarioSymbolKind;
  file: string;
  line: number;
  params: ScenarioSymbolParam[];
  signature: string;
}

export interface ScenarioWord {
  word: string;
  /** Сколько раз слово встретилось в проиндексированных сценариях. */
  count: number;
  /** Файл и строка первого вхождения. */
  file: string;
  line: number;
}
