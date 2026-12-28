import type {
  AuditReport,
  Bootstrap,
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
  schemesUrl: (): Promise<string> => bridge().schemesUrl(),
  copyText: (text: string): Promise<void> => bridge().copyText(text),
};
