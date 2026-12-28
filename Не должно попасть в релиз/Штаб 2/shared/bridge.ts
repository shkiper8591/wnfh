import type { AuditReport, Bootstrap, StatusPayload } from "./api";

export interface HubChannelMap {
  bootstrap: "hub:bootstrap";
  audit: "hub:audit";
  status: "hub:status";
  schemesUrl: "hub:schemes-url";
  copyText: "hub:copy-text";
}

export const HUB_CHANNELS: HubChannelMap = {
  bootstrap: "hub:bootstrap",
  audit: "hub:audit",
  status: "hub:status",
  schemesUrl: "hub:schemes-url",
  copyText: "hub:copy-text",
};

/** Единственный контракт между renderer и main process. */
export interface HubBridge {
  bootstrap(): Promise<Bootstrap>;
  audit(): Promise<AuditReport>;
  status(): Promise<StatusPayload>;
  schemesUrl(): Promise<string>;
  copyText(text: string): Promise<void>;
}
