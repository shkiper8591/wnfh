import type {
  AuditReport,
  Bootstrap,
  SchemeDocument,
  SchemasterMutationPayload,
  SchemasterRelayoutPayload,
  SchemasterSchemaPayload,
  SchemasterStatusPayload,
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
}
