import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  ArticleEntry,
  Bootstrap,
  Catalog,
  Category,
  FunctionEntry,
  KnowledgeEntry,
} from "../../shared/api";
import { hubApi } from "../api/hub";

interface HubContextValue {
  data: Bootstrap | null;
  loading: boolean;
  error: string | null;
  reload(): Promise<void>;
  refreshStatus(): Promise<void>;
  functions: FunctionEntry[];
  articles: ArticleEntry[];
  catalog: Catalog;
  entryById: ReadonlyMap<string, KnowledgeEntry>;
  categoryById: ReadonlyMap<string, Category>;
}

const HubContext = createContext<HubContextValue | null>(null);

const EMPTY_CATALOG: Catalog = {
  achievement_keys: [],
  channels: [],
  time_values: [],
  relationship_tags: [],
  characters: [],
  choice_ids: [],
};

export function HubProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async (): Promise<void> => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const payload = await hubApi.bootstrap();
      if (id === requestId.current) setData(payload);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      if (id === requestId.current) setError(message);
      throw reason;
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load().catch(() => undefined);
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const reload = useCallback(async (): Promise<void> => {
    await load();
  }, [load]);

  const refreshStatus = useCallback(async (): Promise<void> => {
    try {
      const status = await hubApi.status();
      setData((previous) =>
        previous
          ? {
              ...previous,
              schemaster: status.schemaster,
              stats: { ...previous.stats, ...status.stats },
            }
          : previous,
      );
    } catch {
      // Статус — необязательное обновление, основной экран продолжает работать.
    }
  }, []);

  const value = useMemo<HubContextValue>(() => {
    const entries = data?.knowledge.entries ?? [];
    const functions = entries.filter(
      (entry): entry is FunctionEntry => entry.type === "function",
    );
    const articles = entries.filter(
      (entry): entry is ArticleEntry => entry.type === "article",
    );
    return {
      data,
      loading,
      error,
      reload,
      refreshStatus,
      functions,
      articles,
      catalog: data?.catalog ?? EMPTY_CATALOG,
      entryById: new Map(entries.map((entry) => [entry.id, entry])),
      categoryById: new Map(
        (data?.knowledge.categories ?? []).map((category) => [
          category.id,
          category,
        ]),
      ),
    };
  }, [data, loading, error, reload, refreshStatus]);

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}

export function useHub(): HubContextValue {
  const value = useContext(HubContext);
  if (!value) throw new Error("useHub вызван вне HubProvider.");
  return value;
}
