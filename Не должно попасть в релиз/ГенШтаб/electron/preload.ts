import { contextBridge, ipcRenderer } from "electron";
import type { HubBridge, HubChannelMap } from "../shared/bridge";

// Sandboxed preload не может подключать локальные модули, поэтому
// имена каналов продублированы здесь и проверены типом HubChannelMap.
const CHANNELS: HubChannelMap = {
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

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  try {
    return (await ipcRenderer.invoke(channel, ...args)) as T;
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    const cleaned = raw.replace(
      /^Error invoking remote method '[^']+': (?:Error: )?/,
      "",
    );
    throw new Error(cleaned);
  }
}

const bridge: HubBridge = {
  bootstrap: () => invoke(CHANNELS.bootstrap),
  audit: () => invoke(CHANNELS.audit),
  status: () => invoke(CHANNELS.status),
  schemasterSchema: () => invoke(CHANNELS.schemasterSchema),
  schemasterStatus: () => invoke(CHANNELS.schemasterStatus),
  schemasterGenerate: (schema) => invoke(CHANNELS.schemasterGenerate, schema),
  schemasterRelayout: (schema, day) =>
    invoke(CHANNELS.schemasterRelayout, schema, day),
  schemasterSave: (schema) => invoke(CHANNELS.schemasterSave, schema),
  schemasterBake: (schema) => invoke(CHANNELS.schemasterBake, schema),
  schemasterLoadBaked: () => invoke(CHANNELS.schemasterLoadBaked),
  copyText: (text) => invoke(CHANNELS.copyText, text),
  scenarioTree: () => invoke(CHANNELS.scenarioTree),
  scenarioRead: (path) => invoke(CHANNELS.scenarioRead, path),
  scenarioSave: (request) => invoke(CHANNELS.scenarioSave, request),
  scenarioSymbols: () => invoke(CHANNELS.scenarioSymbols),
  scenarioWords: () => invoke(CHANNELS.scenarioWords),
  editorSetDirty: (dirty) => invoke(CHANNELS.editorSetDirty, dirty),
  editorCompleteClose: (ok) => invoke(CHANNELS.editorCompleteClose, ok),
  onEditorSaveAllRequest: (handler) => {
    const listener = () => handler();
    ipcRenderer.on(CHANNELS.editorSaveAllRequest, listener);
    return () => {
      ipcRenderer.removeListener(CHANNELS.editorSaveAllRequest, listener);
    };
  },
};

contextBridge.exposeInMainWorld("hub", bridge);
