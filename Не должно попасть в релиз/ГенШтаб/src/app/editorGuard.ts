type SaveAllHandler = () => Promise<boolean>;

let dirty = false;
let saveAllHandler: SaveAllHandler | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function subscribeEditorGuard(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getEditorDirty(): boolean {
  return dirty;
}

export function setEditorDirty(value: boolean): void {
  if (dirty === value) return;
  dirty = value;
  emit();
}

export function registerEditorSaveAll(handler: SaveAllHandler): () => void {
  saveAllHandler = handler;
  return () => {
    if (saveAllHandler === handler) saveAllHandler = null;
  };
}

export async function saveAllOpenScenarios(): Promise<boolean> {
  if (!saveAllHandler) return true;
  try {
    return await saveAllHandler();
  } catch {
    return false;
  }
}
