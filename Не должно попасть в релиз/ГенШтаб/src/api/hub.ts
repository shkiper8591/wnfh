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
} from "../../shared/api";
import type { HubBridge } from "../../shared/bridge";

function bridge(): HubBridge {
  if (typeof window === "undefined" || !window.hub) {
    throw new Error(
      "Мост Electron недоступен. Запустите приложение командой «pnpm dev» или через собранный ярлык.",
    );
  }
  return window.hub;
}

export const hubApi = {
  bootstrap: (): Promise<Bootstrap> => bridge().bootstrap(),
  audit: (): Promise<AuditReport> => bridge().audit(),
  status: (): Promise<StatusPayload> => bridge().status(),
  schemasterSchema: (): Promise<SchemasterSchemaPayload> =>
    bridge().schemasterSchema(),
  schemasterStatus: (): Promise<SchemasterStatusPayload> =>
    bridge().schemasterStatus(),
  schemasterGenerate: (
    schema: SchemeDocument,
  ): Promise<SchemasterMutationPayload> => bridge().schemasterGenerate(schema),
  schemasterRelayout: (
    schema: SchemeDocument,
    day: number,
  ): Promise<SchemasterRelayoutPayload> =>
    bridge().schemasterRelayout(schema, day),
  schemasterSave: (
    schema: SchemeDocument,
  ): Promise<SchemasterMutationPayload> => bridge().schemasterSave(schema),
  schemasterBake: (
    schema: SchemeDocument,
  ): Promise<SchemasterMutationPayload> => bridge().schemasterBake(schema),
  schemasterLoadBaked: (): Promise<SchemasterMutationPayload> =>
    bridge().schemasterLoadBaked(),
  copyText: (text: string): Promise<void> => bridge().copyText(text),
  scenarioTree: (): Promise<ScenarioTreeEntry[]> => bridge().scenarioTree(),
  scenarioRead: (path: string): Promise<ScenarioFilePayload> =>
    bridge().scenarioRead(path),
  scenarioSave: (request: ScenarioSaveRequest): Promise<ScenarioSaveResult> =>
    bridge().scenarioSave(request),
  scenarioSymbols: (): Promise<ScenarioSymbol[]> =>
    bridge().scenarioSymbols(),
  scenarioWords: (): Promise<ScenarioWord[]> => bridge().scenarioWords(),
  editorSetDirty: (dirty: boolean): Promise<void> =>
    bridge().editorSetDirty(dirty),
  editorCompleteClose: (ok: boolean): Promise<void> =>
    bridge().editorCompleteClose(ok),
  onEditorSaveAllRequest: (handler: () => void): (() => void) =>
    bridge().onEditorSaveAllRequest(handler),
};
