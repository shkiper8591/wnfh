import type {
  AuditReport,
  Bootstrap,
  SchemeDocument,
  SchemasterMutationPayload,
  SchemasterRelayoutPayload,
  SchemasterSchemaPayload,
  SchemasterStatusPayload,
  ScenarioFilePayload,
  ScenarioSaveRequest,
  ScenarioSaveResult,
  ScenarioSymbol,
  ScenarioTreeEntry,
  ScenarioWord,
  StatusPayload,
} from "./api";

export interface HubChannelMap {
  bootstrap: "hub:bootstrap";
  audit: "hub:audit";
  status: "hub:status";
  schemasterSchema: "hub:schemaster:schema";
  schemasterStatus: "hub:schemaster:status";
  schemasterGenerate: "hub:schemaster:generate";
  schemasterRelayout: "hub:schemaster:relayout";
  schemasterSave: "hub:schemaster:save";
  schemasterBake: "hub:schemaster:bake";
  schemasterLoadBaked: "hub:schemaster:load-baked";
  copyText: "hub:copy-text";
  scenarioTree: "hub:scenario:tree";
  scenarioRead: "hub:scenario:read";
  scenarioSave: "hub:scenario:save";
  scenarioSymbols: "hub:scenario:symbols";
  scenarioWords: "hub:scenario:words";
  editorSetDirty: "hub:editor:dirty";
  editorCompleteClose: "hub:editor:close-result";
  editorSaveAllRequest: "hub:editor:save-all-request";
}

export const HUB_CHANNELS: HubChannelMap = {
  bootstrap: "hub:bootstrap",
  audit: "hub:audit",
  status: "hub:status",
  schemasterSchema: "hub:schemaster:schema",
  schemasterStatus: "hub:schemaster:status",
  schemasterGenerate: "hub:schemaster:generate",
  schemasterRelayout: "hub:schemaster:relayout",
  schemasterSave: "hub:schemaster:save",
  schemasterBake: "hub:schemaster:bake",
  schemasterLoadBaked: "hub:schemaster:load-baked",
  copyText: "hub:copy-text",
  scenarioTree: "hub:scenario:tree",
  scenarioRead: "hub:scenario:read",
  scenarioSave: "hub:scenario:save",
  scenarioSymbols: "hub:scenario:symbols",
  scenarioWords: "hub:scenario:words",
  editorSetDirty: "hub:editor:dirty",
  editorCompleteClose: "hub:editor:close-result",
  editorSaveAllRequest: "hub:editor:save-all-request",
};

/** Единственный контракт между renderer и main process. */
export interface HubBridge {
  bootstrap(): Promise<Bootstrap>;
  audit(): Promise<AuditReport>;
  status(): Promise<StatusPayload>;
  schemasterSchema(): Promise<SchemasterSchemaPayload>;
  schemasterStatus(): Promise<SchemasterStatusPayload>;
  schemasterGenerate(schema: SchemeDocument): Promise<SchemasterMutationPayload>;
  schemasterRelayout(
    schema: SchemeDocument,
    day: number,
  ): Promise<SchemasterRelayoutPayload>;
  schemasterSave(schema: SchemeDocument): Promise<SchemasterMutationPayload>;
  schemasterBake(schema: SchemeDocument): Promise<SchemasterMutationPayload>;
  schemasterLoadBaked(): Promise<SchemasterMutationPayload>;
  copyText(text: string): Promise<void>;
  scenarioTree(): Promise<ScenarioTreeEntry[]>;
  scenarioRead(path: string): Promise<ScenarioFilePayload>;
  scenarioSave(request: ScenarioSaveRequest): Promise<ScenarioSaveResult>;
  scenarioSymbols(): Promise<ScenarioSymbol[]>;
  scenarioWords(): Promise<ScenarioWord[]>;
  editorSetDirty(dirty: boolean): Promise<void>;
  editorCompleteClose(ok: boolean): Promise<void>;
  onEditorSaveAllRequest(handler: () => void): () => void;
}
