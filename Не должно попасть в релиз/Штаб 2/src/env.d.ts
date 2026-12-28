/// <reference types="vite/client" />

import type { HubBridge } from "../shared/bridge";

declare global {
  interface Window {
    hub: HubBridge;
  }
}

export {};
