import { contextBridge, ipcRenderer } from "electron";
import type { HubBridge, HubChannelMap } from "../shared/bridge";

// Sandboxed preload не может подключать локальные модули, поэтому
// имена каналов продублированы здесь и проверены типом HubChannelMap.
const CHANNELS: HubChannelMap = {
  bootstrap: "hub:bootstrap",
  audit: "hub:audit",
  status: "hub:status",
  schemesUrl: "hub:schemes-url",
  copyText: "hub:copy-text",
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
  schemesUrl: () => invoke(CHANNELS.schemesUrl),
  copyText: (text) => invoke(CHANNELS.copyText, text),
};

contextBridge.exposeInMainWorld("hub", bridge);
