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
