import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { App } from "antd";
import { hubApi } from "../api/hub";
import type {
  SchemeDocument,
  SchemasterMutationPayload,
  SchemasterRelayoutPayload,
  SchemasterStatus,
} from "../../shared/api";
import {
  canonicalEdgeId,
  cloneDocument,
  daysWithNodes,
  ensureOverrides,
  isBakedCurrent,
  isSourceStale,
  makeManualEdge,
  maxEdgeOrder,
  nodesForDay,
  validateNewEdge,
} from "../domain/schemaster";

export type SchemeSelection = {
  type: "node" | "edge";
  id: string;
};

const STORAGE_KEY = "genshtab.schemaster.day";
const HISTORY_LIMIT = 60;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readStoredDay(): number | null {
  try {
    const value = Number.parseInt(localStorage.getItem(STORAGE_KEY) ?? "", 10);
    return Number.isNaN(value) ? null : value;
  } catch {
    return null;
  }
}

function storeDay(day: number | null): void {
  try {
    if (day === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(day));
  } catch {
    // localStorage может быть недоступен — выбор дня просто не запомнится.
  }
}

function preferredDay(
  document: SchemeDocument,
  current: number | null,
): number | null {
  const days = daysWithNodes(document);
  if (current !== null && days.includes(current)) return current;
  const stored = readStoredDay();
  if (stored !== null && days.includes(stored)) return stored;
  if (days.includes(8)) return 8;
  return days.length ? days[0] : null;
}

export function useSchemaster() {
  const { message } = App.useApp();
  const [schema, setSchema] = useState<SchemeDocument | null>(null);
  const [status, setStatus] = useState<SchemasterStatus | null>(null);
  const [currentDay, setCurrentDayState] = useState<number | null>(null);
  const [selection, setSelectionState] = useState<SchemeSelection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyCount, setBusyCount] = useState(0);
  const [busyText, setBusyText] = useState("");
  const [dirty, setDirtyState] = useState(false);
  const [historyCount, setHistoryCount] = useState(0);
  const [futureCount, setFutureCount] = useState(0);
  const [fitVersion, setFitVersion] = useState(0);

  const schemaRef = useRef<SchemeDocument | null>(null);
  const statusRef = useRef<SchemasterStatus | null>(null);
  const currentDayRef = useRef<number | null>(null);
  const selectionRef = useRef<SchemeSelection | null>(null);
  const busyRef = useRef(0);
  const dirtyRef = useRef(false);
  const historyRef = useRef<SchemeDocument[]>([]);
  const futureRef = useRef<SchemeDocument[]>([]);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const requestRef = useRef(0);

  const commitSchema = useCallback((next: SchemeDocument) => {
    schemaRef.current = next;
    setSchema(next);
  }, []);

  const commitStatus = useCallback((next: SchemasterStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const select = useCallback((next: SchemeSelection | null) => {
    selectionRef.current = next;
    setSelectionState(next);
  }, []);

  const setCurrentDay = useCallback((day: number | null) => {
    currentDayRef.current = day;
    setCurrentDayState(day);
    storeDay(day);
  }, []);

  const markDirty = useCallback((value: boolean) => {
    dirtyRef.current = value;
    setDirtyState(value);
  }, []);

  const syncHistoryCounts = useCallback(() => {
    setHistoryCount(historyRef.current.length);
    setFutureCount(futureRef.current.length);
  }, []);

  const pushHistory = useCallback(() => {
    const current = schemaRef.current;
    if (!current) return;
    historyRef.current.push(cloneDocument(current));
    if (historyRef.current.length > HISTORY_LIMIT) historyRef.current.shift();
    futureRef.current = [];
    syncHistoryCounts();
  }, [syncHistoryCounts]);

  const applyDocumentState = useCallback(
    (document: SchemeDocument, markAsDirty: boolean) => {
      ensureOverrides(document);
      commitSchema(document);
      markDirty(markAsDirty);
      const currentSelection = selectionRef.current;
      if (currentSelection) {
        const exists =
          currentSelection.type === "node"
            ? Boolean(document.nodes[currentSelection.id])
            : Boolean(document.edges[currentSelection.id]);
        if (!exists) select(null);
      }
      const current = currentDayRef.current;
      if (current === null || !daysWithNodes(document).includes(current)) {
        setCurrentDay(preferredDay(document, null));
        select(null);
      }
    },
    [commitSchema, markDirty, select, setCurrentDay],
  );

  const applyMutation = useCallback(
    (payload: SchemasterMutationPayload) => {
      const document = cloneDocument(payload.schema);
      commitStatus(payload.status);
      applyDocumentState(document, false);
    },
    [applyDocumentState, commitStatus],
  );

  const load = useCallback(async (): Promise<void> => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const payload = await hubApi.schemasterSchema();
      if (requestId !== requestRef.current) return;
      const document = cloneDocument(payload.schema);
      ensureOverrides(document);
      historyRef.current = [];
      futureRef.current = [];
      syncHistoryCounts();
      schemaRef.current = document;
      setSchema(document);
      commitStatus(payload.status);
      setCurrentDay(preferredDay(document, null));
      select(null);
      markDirty(false);
      setLoading(false);
      setFitVersion((value) => value + 1);
    } catch (reason) {
      if (requestId !== requestRef.current) return;
      setError(errorText(reason));
      setLoading(false);
    }
  }, [
    commitStatus,
    markDirty,
    select,
    setCurrentDay,
    syncHistoryCounts,
  ]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  const runTask = useCallback(
    (label: string, task: () => Promise<void>): Promise<boolean> => {
      busyRef.current += 1;
      setBusyCount(busyRef.current);
      setBusyText(label);
      const job = queueRef.current.then(async () => {
        setBusyText(label);
        try {
          await task();
          return true;
        } catch (reason) {
          message.error(errorText(reason));
          return false;
        } finally {
          busyRef.current = Math.max(0, busyRef.current - 1);
          setBusyCount(busyRef.current);
        }
      });
      queueRef.current = job.then(
        () => undefined,
        () => undefined,
      );
      return job;
    },
    [message],
  );

  const applyRelayout = useCallback(
    (day: number, payload: SchemasterRelayoutPayload) => {
      const current = schemaRef.current;
      if (!current) return;
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      if (payload.positions) overrides.positions = payload.positions;
      if (payload.offsets) overrides.offsets = payload.offsets;
      next.layouts[String(day)] = payload.layout;
      if (payload.validation) next.validation = payload.validation;
      commitSchema(next);
    },
    [commitSchema],
  );

  const scheduleRelayout = useCallback(
    (day: number): Promise<boolean> =>
      runTask("Пересчитываю стрелки…", async () => {
        const current = schemaRef.current;
        if (!current) return;
        const payload = await hubApi.schemasterRelayout(current, day);
        applyRelayout(day, payload);
      }),
    [applyRelayout, runTask],
  );

  const guardBusy = useCallback((): boolean => {
    if (busyRef.current > 0) {
      message.warning("Дождитесь окончания текущей операции.");
      return false;
    }
    return true;
  }, [message]);

  const switchDay = useCallback(
    (day: number) => {
      if (Number(day) === Number(currentDayRef.current)) return;
      setCurrentDay(day);
      select(null);
    },
    [select, setCurrentDay],
  );

  const restoreHistoryDocument = useCallback(
    (document: SchemeDocument) => {
      ensureOverrides(document);
      commitSchema(document);
      markDirty(true);
      select(null);
      const current = currentDayRef.current;
      if (
        current === null ||
        !daysWithNodes(document).includes(current)
      ) {
        setCurrentDay(preferredDay(document, null));
      }
      setFitVersion((value) => value + 1);
    },
    [commitSchema, markDirty, select, setCurrentDay],
  );

  const undo = useCallback(() => {
    if (busyRef.current > 0 || historyRef.current.length === 0) return;
    const current = schemaRef.current;
    if (current) futureRef.current.push(cloneDocument(current));
    const previous = historyRef.current.pop();
    if (!previous) return;
    syncHistoryCounts();
    restoreHistoryDocument(previous);
  }, [restoreHistoryDocument, syncHistoryCounts]);

  const redo = useCallback(() => {
    if (busyRef.current > 0 || futureRef.current.length === 0) return;
    const current = schemaRef.current;
    if (current) historyRef.current.push(cloneDocument(current));
    const next = futureRef.current.pop();
    if (!next) return;
    syncHistoryCounts();
    restoreHistoryDocument(next);
  }, [restoreHistoryDocument, syncHistoryCounts]);

  const moveNode = useCallback(
    (nodeId: string, x: number, y: number) => {
      if (!guardBusy()) return;
      const current = schemaRef.current;
      const node = current?.nodes[nodeId];
      if (!current || !node) return;
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      overrides.positions[nodeId] = { x, y };
      const layoutNode = next.layouts[String(node.day)]?.nodes?.[nodeId];
      if (layoutNode) {
        layoutNode.x = x;
        layoutNode.y = y;
      }
      commitSchema(next);
      markDirty(true);
      void scheduleRelayout(Number(node.day));
    },
    [commitSchema, guardBusy, markDirty, pushHistory, scheduleRelayout],
  );

  const resetNodePosition = useCallback(
    (nodeId: string) => {
      if (!guardBusy()) return;
      const current = schemaRef.current;
      const node = current?.nodes[nodeId];
      if (!current || !node) return;
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      delete overrides.positions[nodeId];
      commitSchema(next);
      markDirty(true);
      void scheduleRelayout(Number(node.day));
    },
    [commitSchema, guardBusy, markDirty, pushHistory, scheduleRelayout],
  );

  const setNodeTitle = useCallback(
    (nodeId: string, rawValue: string) => {
      if (!guardBusy()) return;
      const current = schemaRef.current;
      if (!current?.nodes[nodeId]) return;
      const value = rawValue.trim();
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      const node = next.nodes[nodeId];
      if (value) {
        overrides.titles[nodeId] = value;
        node.title = value;
        node.title_overridden = true;
      } else {
        delete overrides.titles[nodeId];
        node.title = node.original_title || "";
        node.title_overridden = false;
      }
      commitSchema(next);
      markDirty(true);
    },
    [commitSchema, guardBusy, markDirty, pushHistory],
  );

  const resetNodeTitle = useCallback(
    (nodeId: string) => {
      if (!guardBusy()) return;
      const current = schemaRef.current;
      if (!current?.nodes[nodeId]) return;
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      const node = next.nodes[nodeId];
      delete overrides.titles[nodeId];
      node.title = node.original_title || "";
      node.title_overridden = false;
      commitSchema(next);
      markDirty(true);
    },
    [commitSchema, guardBusy, markDirty, pushHistory],
  );

  const setNodeHidden = useCallback(
    (nodeId: string, hide: boolean) => {
      if (!guardBusy()) return;
      const current = schemaRef.current;
      const node = current?.nodes[nodeId];
      if (!current || !node) return;
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      const index = overrides.hidden_nodes.indexOf(nodeId);
      if (hide && index === -1) overrides.hidden_nodes.push(nodeId);
      if (!hide && index !== -1) overrides.hidden_nodes.splice(index, 1);
      next.nodes[nodeId].hidden = hide;
      commitSchema(next);
      markDirty(true);
      void scheduleRelayout(Number(node.day));
    },
    [commitSchema, guardBusy, markDirty, pushHistory, scheduleRelayout],
  );

  const addEdge = useCallback(
    (from: string, to: string, option: string | null): string => {
      if (!guardBusy()) return "Дождитесь окончания текущей операции.";
      const current = schemaRef.current;
      if (!current) return "Схема ещё не загружена.";
      const error = validateNewEdge(current, from, to);
      if (error) return error;
      const newId = canonicalEdgeId(from, option, to);
      if (current.edges[newId]) {
        return "Связь с такими параметрами уже существует.";
      }
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      const edge = makeManualEdge(
        next,
        from,
        to,
        option,
        maxEdgeOrder(next) + 1,
      );
      next.edges[newId] = edge;
      overrides.manual_edges[newId] = {
        id: newId,
        from,
        to,
        option: edge.option,
        day: edge.day,
        manual: true,
        replaces: [],
      };
      commitSchema(next);
      markDirty(true);
      select({ type: "edge", id: newId });
      void scheduleRelayout(edge.day);
      return "";
    },
    [commitSchema, guardBusy, markDirty, pushHistory, scheduleRelayout, select],
  );

  const editEdge = useCallback(
    (
      oldId: string,
      from: string,
      to: string,
      option: string | null,
    ): string => {
      if (!guardBusy()) return "Дождитесь окончания текущей операции.";
      const current = schemaRef.current;
      const oldEdge = current?.edges[oldId];
      if (!current || !oldEdge) return "Связь не найдена.";
      const error = validateNewEdge(current, from, to);
      if (error) return error;
      const normalizedOption = option === null ? null : String(option);
      const oldOption =
        oldEdge.option === null || oldEdge.option === undefined
          ? null
          : String(oldEdge.option);
      if (
        from === oldEdge.from &&
        to === oldEdge.to &&
        normalizedOption === oldOption
      ) {
        message.warning("Параметры связи не изменились.");
        return "";
      }
      const newId = canonicalEdgeId(from, normalizedOption, to);
      if (newId !== oldId && current.edges[newId]) {
        return "Связь с такими параметрами уже существует. Удалите старую или выберите другой вариант.";
      }
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      const previous = next.edges[oldId];
      const source = next.nodes[from];
      const originalIds = previous.manual
        ? []
        : previous.collapsed_from?.length
          ? [...previous.collapsed_from]
          : [oldId];
      const replaces = previous.manual
        ? [...(previous.replaces ?? [])]
        : [...originalIds];
      delete next.edges[oldId];
      if (previous.manual) delete overrides.manual_edges[oldId];
      for (const id of originalIds) {
        if (!overrides.deleted_edges.includes(id)) {
          overrides.deleted_edges.push(id);
        }
      }
      const maxOrder = maxEdgeOrder(next);
      const edge = makeManualEdge(
        next,
        from,
        to,
        normalizedOption,
        previous.order || maxOrder + 1,
        replaces,
      );
      edge.day = Number(source.day);
      next.edges[newId] = edge;
      overrides.manual_edges[newId] = {
        id: newId,
        from,
        to,
        option: edge.option,
        day: edge.day,
        manual: true,
        replaces: [...replaces],
      };
      commitSchema(next);
      markDirty(true);
      select({ type: "edge", id: newId });
      void scheduleRelayout(edge.day);
      return "";
    },
    [
      commitSchema,
      guardBusy,
      markDirty,
      message,
      pushHistory,
      scheduleRelayout,
      select,
    ],
  );

  const deleteEdge = useCallback(
    (edgeId: string) => {
      if (!guardBusy()) return;
      const current = schemaRef.current;
      const edge = current?.edges[edgeId];
      if (!current || !edge) return;
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      if (edge.manual) {
        delete overrides.manual_edges[edgeId];
      } else {
        const ids = edge.collapsed_from?.length
          ? edge.collapsed_from
          : [edgeId];
        for (const id of ids) {
          if (!overrides.deleted_edges.includes(id)) {
            overrides.deleted_edges.push(id);
          }
        }
      }
      delete next.edges[edgeId];
      commitSchema(next);
      markDirty(true);
      select(null);
      void scheduleRelayout(Number(edge.day));
    },
    [commitSchema, guardBusy, markDirty, pushHistory, scheduleRelayout, select],
  );

  const revertManualEdge = useCallback(
    (edgeId: string) => {
      if (!guardBusy()) return;
      const current = schemaRef.current;
      const edge = current?.edges[edgeId];
      if (!current || !edge?.manual) return;
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      delete overrides.manual_edges[edgeId];
      for (const originalId of edge.replaces ?? []) {
        const index = overrides.deleted_edges.indexOf(originalId);
        if (index !== -1) overrides.deleted_edges.splice(index, 1);
      }
      delete next.edges[edgeId];
      commitSchema(next);
      markDirty(true);
      select(null);
      void runTask("Восстанавливаю связь из сценария…", async () => {
        const snapshot = schemaRef.current;
        if (!snapshot) return;
        const payload = await hubApi.schemasterGenerate(snapshot);
        applyMutation(payload);
        message.success("Автоматическая связь восстановлена из сценария.");
      });
    },
    [
      applyMutation,
      commitSchema,
      guardBusy,
      markDirty,
      message,
      pushHistory,
      runTask,
      select,
    ],
  );

  const autoLayoutDay = useCallback(
    async (day: number): Promise<boolean> => {
      if (!guardBusy()) return false;
      const current = schemaRef.current;
      if (!current) return false;
      pushHistory();
      const next = cloneDocument(current);
      const overrides = ensureOverrides(next);
      for (const node of nodesForDay(next, day)) {
        delete overrides.positions[node.id];
      }
      commitSchema(next);
      markDirty(true);
      const ok = await scheduleRelayout(day);
      if (ok) {
        message.success(
          "Блоки дня расставлены автоматически. Ручные позиции этого дня сброшены.",
        );
      }
      return ok;
    },
    [commitSchema, guardBusy, markDirty, message, pushHistory, scheduleRelayout],
  );

  const generate = useCallback((): Promise<boolean> => {
    return runTask("Пересобираю схему из сценария…", async () => {
      const current = schemaRef.current;
      if (!current) return;
      const payload = await hubApi.schemasterGenerate(current);
      applyMutation(payload);
      message.success(payload.message || "Схема пересобрана.");
    });
  }, [applyMutation, message, runTask]);

  const save = useCallback((): Promise<boolean> => {
    return runTask("Сохраняю проект…", async () => {
      const current = schemaRef.current;
      if (!current) return;
      const payload = await hubApi.schemasterSave(current);
      applyMutation(payload);
      message.success(payload.message || "Проект сохранён.");
    });
  }, [applyMutation, message, runTask]);

  const bake = useCallback((): Promise<boolean> => {
    if (!schemaRef.current) return Promise.resolve(false);
    if (isSourceStale(schemaRef.current, statusRef.current)) {
      message.warning(
        "Сценарий изменился. Сначала нажмите «Обновить из сценария», потом запекайте.",
      );
      return Promise.resolve(false);
    }
    return runTask("Запекаю схему в мод…", async () => {
      const current = schemaRef.current;
      if (!current) return;
      const payload = await hubApi.schemasterBake(current);
      applyMutation(payload);
      message.success(payload.message || "Схема запечена в мод.");
    });
  }, [applyMutation, message, runTask]);

  const loadBaked = useCallback((): Promise<boolean> => {
    if (!statusRef.current?.baked_exists) {
      message.warning("В моде ещё нет запечённой схемы.");
      return Promise.resolve(false);
    }
    return runTask("Загружаю схему из мода…", async () => {
      const payload = await hubApi.schemasterLoadBaked();
      applyMutation(payload);
      message.success(payload.message || "Загружена запечённая схема.");
    });
  }, [applyMutation, message, runTask]);

  return useMemo(
    () => ({
      schema,
      status,
      currentDay,
      selection,
      loading,
      error,
      busy: busyCount > 0,
      busyText,
      dirty,
      canUndo: historyCount > 0,
      canRedo: futureCount > 0,
      fitVersion,
      sourceStale: isSourceStale(schema, status),
      bakedCurrent: isBakedCurrent(status, isSourceStale(schema, status), dirty),
      load,
      select,
      switchDay,
      undo,
      redo,
      moveNode,
      resetNodePosition,
      setNodeTitle,
      resetNodeTitle,
      setNodeHidden,
      addEdge,
      editEdge,
      deleteEdge,
      revertManualEdge,
      autoLayoutDay,
      generate,
      save,
      bake,
      loadBaked,
    }),
    [
      schema,
      status,
      currentDay,
      selection,
      loading,
      error,
      busyCount,
      busyText,
      dirty,
      historyCount,
      futureCount,
      fitVersion,
      load,
      select,
      switchDay,
      undo,
      redo,
      moveNode,
      resetNodePosition,
      setNodeTitle,
      resetNodeTitle,
      setNodeHidden,
      addEdge,
      editEdge,
      deleteEdge,
      revertManualEdge,
      autoLayoutDay,
      generate,
      save,
      bake,
      loadBaked,
    ],
  );
}

export type SchemasterController = ReturnType<typeof useSchemaster>;
