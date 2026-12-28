import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BulbOutlined,
  CloseOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  ReloadOutlined,
  SaveOutlined,
  SearchOutlined,
  SwapOutlined,
  UndoOutlined,
  RedoOutlined,
} from "@ant-design/icons";
import {
  App,
  Button,
  Input,
  Modal,
  Spin,
  Tooltip,
  type InputRef,
} from "antd";
import { EditorState } from "@codemirror/state";
import type { ViewUpdate } from "@codemirror/view";
import { useSearchParams } from "react-router-dom";
import type {
  FunctionEntry,
  ScenarioEol,
  ScenarioSymbol,
  ScenarioTreeEntry,
  ScenarioWord,
} from "../../shared/api";
import { extractScenarioSymbols } from "../../shared/scenarioSymbols";
import { extractScenarioWords } from "../../shared/scenarioWords";
import { hubApi } from "../api/hub";
import {
  registerEditorSaveAll,
  setEditorDirty,
} from "../app/editorGuard";
import { useHub } from "../app/HubContext";
import type { ScenarioCodeEditorHandle } from "../components/editor/ScenarioCodeEditor";
import {
  ScenarioCodeEditor,
  scenarioEditorExtensions,
} from "../components/editor/ScenarioCodeEditor";
import {
  ScenarioFileList,
  ScenarioFileTree,
} from "../components/editor/ScenarioFileTree";
import { createScenarioCompletionSource } from "../domain/scenarioCompletions";
import {
  filterScenarioFiles,
  flattenScenarioTree,
  formatScenarioSize,
} from "../domain/scenarioFiles";

interface EditorTab {
  path: string;
  name: string;
  content: string;
  savedContent: string;
  eol: ScenarioEol;
  bom: boolean;
  size: number;
  modifiedAt: number;
  saving: boolean;
  savedAt: number | null;
  revision: number;
}

interface CursorInfo {
  line: number;
  column: number;
  selected: number;
  lines: number;
}

interface ConflictState {
  path: string;
}

const EMPTY_CURSOR: CursorInfo = { line: 1, column: 1, selected: 0, lines: 1 };

function isTabDirty(tab: EditorTab): boolean {
  return tab.content !== tab.savedContent;
}

function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

function cursorFromState(state: EditorState): CursorInfo {
  const main = state.selection.main;
  const line = state.doc.lineAt(main.head);
  let selected = 0;
  for (const range of state.selection.ranges) {
    selected += Math.abs(range.to - range.from);
  }
  return {
    line: line.number,
    column: main.head - line.from + 1,
    selected,
    lines: state.doc.lines,
  };
}

function formatSavedTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function defaultCollapsedDirectories(
  entries: ScenarioTreeEntry[],
): Set<string> {
  const collapsed = new Set<string>();
  const walk = (list: ScenarioTreeEntry[], depth: number) => {
    for (const entry of list) {
      if (entry.type !== "directory") continue;
      if (depth >= 1) collapsed.add(entry.path);
      if (entry.children) walk(entry.children, depth + 1);
    }
  };
  walk(entries, 0);
  return collapsed;
}

export default function EditorPage() {
  const { message, modal } = App.useApp();
  const { functions } = useHub();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tree, setTree] = useState<ScenarioTreeEntry[]>([]);
  const [files, setFiles] = useState<
    ReturnType<typeof flattenScenarioTree>
  >([]);
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [treeFilter, setTreeFilter] = useState("");
  const [openingPath, setOpeningPath] = useState<string | null>(null);

  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [cursorInfo, setCursorInfo] = useState<CursorInfo>(EMPTY_CURSOR);

  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [quickIndex, setQuickIndex] = useState(0);

  const [pendingClose, setPendingClose] = useState<string | null>(null);
  const [closeSaving, setCloseSaving] = useState(false);
  const [conflict, setConflict] = useState<ConflictState | null>(null);

  const tabsRef = useRef<EditorTab[]>([]);
  const activePathRef = useRef<string | null>(null);
  const editorStatesRef = useRef(new Map<string, EditorState>());
  const editorHandleRef = useRef<ScenarioCodeEditorHandle | null>(null);
  const openGenerationRef = useRef(0);
  const savingPromisesRef = useRef(new Map<string, Promise<boolean>>());
  const treeLoadedRef = useRef(false);
  const initialFileHandledRef = useRef(false);
  const quickInputRef = useRef<InputRef | null>(null);
  const knownFunctionsRef = useRef<FunctionEntry[]>([]);
  knownFunctionsRef.current = functions;
  const indexedSymbolsRef = useRef<ScenarioSymbol[]>([]);
  const indexedWordsRef = useRef<ScenarioWord[]>([]);
  const symbolsGenerationRef = useRef(0);

  const completionSource = useMemo(
    () =>
      createScenarioCompletionSource(() => {
        const liveSymbols: ScenarioSymbol[] = [];
        const liveWords: ScenarioWord[] = [];
        for (const tab of tabsRef.current) {
          liveSymbols.push(...extractScenarioSymbols(tab.path, tab.content));
          liveWords.push(...extractScenarioWords(tab.path, tab.content));
        }
        return {
          functions: knownFunctionsRef.current,
          symbols: [...indexedSymbolsRef.current, ...liveSymbols],
          words: [...indexedWordsRef.current, ...liveWords],
        };
      }),
    [],
  );

  const applyTabs = useCallback(
    (updater: (current: EditorTab[]) => EditorTab[]) => {
      const next = updater(tabsRef.current);
      tabsRef.current = next;
      setTabs(next);
    },
    [],
  );

  const updateTab = useCallback(
    (path: string, updater: (tab: EditorTab) => EditorTab) => {
      applyTabs((current) =>
        current.map((tab) => (tab.path === path ? updater(tab) : tab)),
      );
    },
    [applyTabs],
  );

  const setActiveFile = useCallback(
    (path: string | null, cursor: CursorInfo = EMPTY_CURSOR) => {
      activePathRef.current = path;
      setActivePath(path);
      setCursorInfo(cursor);
    },
    [],
  );

  const loadTree = useCallback(async () => {
    setTreeLoading(true);
    setTreeError(null);
    try {
      const entries = await hubApi.scenarioTree();
      setTree(entries);
      setFiles(flattenScenarioTree(entries));
      if (!treeLoadedRef.current) {
        setCollapsed(defaultCollapsedDirectories(entries));
        treeLoadedRef.current = true;
      }
    } catch (reason) {
      setTreeError(errorMessage(reason));
    } finally {
      setTreeLoading(false);
    }
  }, []);

  const loadIndex = useCallback(async () => {
    const generation = ++symbolsGenerationRef.current;
    const [symbolsResult, wordsResult] = await Promise.allSettled([
      hubApi.scenarioSymbols(),
      hubApi.scenarioWords(),
    ]);
    if (generation !== symbolsGenerationRef.current) return;
    if (symbolsResult.status === "fulfilled") {
      indexedSymbolsRef.current = symbolsResult.value;
    }
    if (wordsResult.status === "fulfilled") {
      indexedWordsRef.current = wordsResult.value;
    }
  }, []);

  const refreshFilesAndIndex = useCallback(() => {
    void loadTree();
    void loadIndex();
  }, [loadIndex, loadTree]);

  const handleEditorUpdate = useCallback(
    (path: string, update: ViewUpdate) => {
      editorStatesRef.current.set(path, update.state);
      if (update.docChanged) {
        const content = update.state.doc.toString();
        updateTab(path, (tab) =>
          tab.content === content ? tab : { ...tab, content },
        );
      }
      if (update.docChanged || update.selectionSet) {
        setCursorInfo(cursorFromState(update.state));
      }
    },
    [updateTab],
  );

  const createStateForTab = useCallback(
    (path: string, content: string, lineNumber?: number): EditorState => {
      let state = EditorState.create({
        doc: content,
        extensions: scenarioEditorExtensions(
          (update) => handleEditorUpdate(path, update),
          completionSource,
        ),
      });
      if (lineNumber && lineNumber > 1) {
        const lastLine = state.doc.lines;
        const safeLine = Math.min(Math.max(1, lineNumber), lastLine);
        const line = state.doc.line(safeLine);
        state = state.update({ selection: { anchor: line.from } }).state;
      }
      return state;
    },
    [completionSource, handleEditorUpdate],
  );

  const openFile = useCallback(
    async (path: string, lineNumber?: number): Promise<void> => {
      setQuickOpen(false);
      setQuickQuery("");
      setQuickIndex(0);

      const existing = tabsRef.current.find((tab) => tab.path === path);
      if (existing) {
        openGenerationRef.current += 1;
        setOpeningPath(null);
        if (activePathRef.current === existing.path) {
          if (lineNumber) {
            editorHandleRef.current?.jumpToLine(lineNumber);
          } else {
            editorHandleRef.current?.focus();
          }
          return;
        }

        let state = editorStatesRef.current.get(existing.path);
        if (lineNumber && state) {
          const safeLine = Math.min(
            Math.max(1, lineNumber),
            state.doc.lines,
          );
          const line = state.doc.line(safeLine);
          state = state.update({ selection: { anchor: line.from } }).state;
          editorStatesRef.current.set(existing.path, state);
        }
        setActiveFile(
          existing.path,
          state ? cursorFromState(state) : EMPTY_CURSOR,
        );
        requestAnimationFrame(() => editorHandleRef.current?.focus());
        return;
      }

      const token = ++openGenerationRef.current;
      setOpeningPath(path);
      try {
        const payload = await hubApi.scenarioRead(path);
        if (token !== openGenerationRef.current) return;
        const tab: EditorTab = {
          path: payload.path,
          name: payload.name,
          content: payload.content,
          savedContent: payload.content,
          eol: payload.eol,
          bom: payload.bom,
          size: payload.size,
          modifiedAt: payload.modified_at,
          saving: false,
          savedAt: null,
          revision: 0,
        };
        const state = createStateForTab(
          payload.path,
          payload.content,
          lineNumber,
        );
        if (!tabsRef.current.some((item) => item.path === payload.path)) {
          editorStatesRef.current.set(payload.path, state);
          applyTabs((current) => [...current, tab]);
        }
        setActiveFile(payload.path, cursorFromState(state));
        requestAnimationFrame(() => editorHandleRef.current?.focus());
      } catch (reason) {
        if (token === openGenerationRef.current) {
          message.error(`Не удалось открыть сценарий: ${errorMessage(reason)}`);
        }
      } finally {
        if (token === openGenerationRef.current) setOpeningPath(null);
      }
    },
    [applyTabs, createStateForTab, message, setActiveFile],
  );

  const activateTab = useCallback(
    (path: string) => {
      if (activePathRef.current === path) {
        editorHandleRef.current?.focus();
        return;
      }
      const state = editorStatesRef.current.get(path);
      setActiveFile(path, state ? cursorFromState(state) : EMPTY_CURSOR);
      requestAnimationFrame(() => editorHandleRef.current?.focus());
    },
    [setActiveFile],
  );

  const closeTabNow = useCallback(
    (path: string) => {
      const current = tabsRef.current;
      const index = current.findIndex((tab) => tab.path === path);
      if (index < 0) return;
      const next = current.filter((tab) => tab.path !== path);
      const wasActive = activePathRef.current === path;
      editorStatesRef.current.delete(path);
      applyTabs(() => next);
      if (wasActive) {
        const fallback = next[index] ?? next[index - 1] ?? null;
        const fallbackState = fallback
          ? editorStatesRef.current.get(fallback.path)
          : null;
        setActiveFile(
          fallback ? fallback.path : null,
          fallbackState ? cursorFromState(fallbackState) : EMPTY_CURSOR,
        );
        requestAnimationFrame(() => editorHandleRef.current?.focus());
      }
    },
    [applyTabs, setActiveFile],
  );

  const requestCloseTab = useCallback(
    (path: string) => {
      const tab = tabsRef.current.find((item) => item.path === path);
      if (!tab) return;
      if (isTabDirty(tab)) {
        setPendingClose(path);
      } else {
        closeTabNow(path);
      }
    },
    [closeTabNow],
  );

  const saveTab = useCallback(
    async (path: string, force = false): Promise<boolean> => {
      let current = tabsRef.current.find((tab) => tab.path === path);
      if (!current) return true;

      const existingTask = savingPromisesRef.current.get(path);
      if (existingTask) {
        const existingOk = await existingTask;
        if (!existingOk) return false;
        current = tabsRef.current.find((tab) => tab.path === path);
        if (!current) return true;
        if (!force && !isTabDirty(current)) return true;
      }
      if (!force && !isTabDirty(current)) return true;

      const tabAtStart = current;
      const contentAtStart = tabAtStart.content;
      updateTab(path, (tab) => ({ ...tab, saving: true }));

      const run = async (): Promise<boolean> => {
        try {
          const result = await hubApi.scenarioSave({
            path,
            content: contentAtStart,
            eol: tabAtStart.eol,
            bom: tabAtStart.bom,
            expected_modified_at: force ? null : tabAtStart.modifiedAt,
          });
          if (result.status === "conflict") {
            updateTab(path, (tab) => ({ ...tab, saving: false }));
            setConflict({ path });
            return false;
          }
          updateTab(path, (tab) => ({
            ...tab,
            saving: false,
            savedContent: contentAtStart,
            modifiedAt: result.modified_at,
            size: result.size,
            savedAt: Date.now(),
          }));
          void loadIndex();
          return true;
        } catch (reason) {
          updateTab(path, (tab) => ({ ...tab, saving: false }));
          message.error(
            `Не удалось сохранить ${tabAtStart.name}: ${errorMessage(reason)}`,
          );
          return false;
        }
      };

      const task = run();
      savingPromisesRef.current.set(path, task);
      const cleanup = () => {
        if (savingPromisesRef.current.get(path) === task) {
          savingPromisesRef.current.delete(path);
        }
      };
      void task.then(cleanup, cleanup);
      return task;
    },
    [loadIndex, message, updateTab],
  );

  const saveAll = useCallback(async (): Promise<boolean> => {
    const paths = tabsRef.current
      .filter((tab) => isTabDirty(tab))
      .map((tab) => tab.path);
    for (const path of paths) {
      if (!(await saveTab(path))) return false;
    }
    return !tabsRef.current.some((tab) => isTabDirty(tab));
  }, [saveTab]);

  const reloadTabFromDisk = useCallback(
    async (path: string): Promise<boolean> => {
      try {
        const payload = await hubApi.scenarioRead(path);
        const state = createStateForTab(payload.path, payload.content);
        editorStatesRef.current.set(payload.path, state);
        updateTab(payload.path, (tab) => ({
          ...tab,
          content: payload.content,
          savedContent: payload.content,
          eol: payload.eol,
          bom: payload.bom,
          size: payload.size,
          modifiedAt: payload.modified_at,
          saving: false,
          savedAt: null,
          revision: tab.revision + 1,
        }));
        if (activePathRef.current === payload.path) {
          setCursorInfo(cursorFromState(state));
        }
        void loadIndex();
        return true;
      } catch (reason) {
        message.error(
          `Не удалось загрузить сценарий с диска: ${errorMessage(reason)}`,
        );
        return false;
      }
    },
    [createStateForTab, loadIndex, message, updateTab],
  );

  const openQuickOpen = useCallback(() => {
    setQuickQuery("");
    setQuickIndex(0);
    setQuickOpen(true);
  }, []);

  useEffect(() => {
    void loadTree();
    void loadIndex();
  }, [loadIndex, loadTree]);

  useEffect(() => {
    if (initialFileHandledRef.current || files.length === 0) return;
    initialFileHandledRef.current = true;
    const requestedFile = searchParams.get("file");
    if (!requestedFile) return;
    const rawLine = Number(searchParams.get("line"));
    void openFile(
      requestedFile,
      Number.isFinite(rawLine) && rawLine > 0
        ? Math.floor(rawLine)
        : undefined,
    );
    setSearchParams({}, { replace: true });
  }, [files.length, openFile, searchParams, setSearchParams]);

  const dirtyPaths = useMemo(
    () =>
      new Set(
        tabs.filter((tab) => isTabDirty(tab)).map((tab) => tab.path),
      ),
    [tabs],
  );
  const hasDirty = dirtyPaths.size > 0;

  useEffect(() => {
    setEditorDirty(hasDirty);
    void hubApi.editorSetDirty(hasDirty).catch(() => undefined);
  }, [hasDirty]);

  useEffect(
    () => () => {
      setEditorDirty(false);
      void hubApi.editorSetDirty(false).catch(() => undefined);
    },
    [],
  );

  useEffect(() => registerEditorSaveAll(saveAll), [saveAll]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      const hasActiveFile = Boolean(activePathRef.current);

      if (key === "s") {
        if (!hasActiveFile || conflict || pendingClose) return;
        event.preventDefault();
        void saveTab(activePathRef.current as string);
        return;
      }
      if (key === "p" || key === "o") {
        if (conflict || pendingClose) return;
        event.preventDefault();
        openQuickOpen();
        return;
      }
      if (key === "w") {
        if (!hasActiveFile || quickOpen || conflict || pendingClose) return;
        event.preventDefault();
        requestCloseTab(activePathRef.current as string);
        return;
      }
      if (key === "f" || key === "h") {
        if (
          !hasActiveFile ||
          quickOpen ||
          conflict ||
          pendingClose
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (key === "f") editorHandleRef.current?.openSearch();
        else editorHandleRef.current?.openReplace();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [
    conflict,
    openQuickOpen,
    pendingClose,
    quickOpen,
    requestCloseTab,
    saveTab,
  ]);

  useEffect(() => {
    if (!quickOpen) return;
    const frame = requestAnimationFrame(() => {
      quickInputRef.current?.focus();
      quickInputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [quickOpen]);

  const filteredFiles = useMemo(
    () => filterScenarioFiles(files, treeFilter),
    [files, treeFilter],
  );
  const quickResults = useMemo(
    () => filterScenarioFiles(files, quickQuery),
    [files, quickQuery],
  );

  useEffect(() => {
    if (quickIndex < quickResults.length) return;
    setQuickIndex(Math.max(0, quickResults.length - 1));
  }, [quickIndex, quickResults.length]);

  useEffect(() => {
    if (!quickOpen) return;
    const element = document.querySelector<HTMLElement>(
      `[data-quick-index="${quickIndex}"]`,
    );
    element?.scrollIntoView({ block: "nearest" });
  }, [quickIndex, quickOpen]);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.path === activePath) ?? null,
    [activePath, tabs],
  );
  const activeState =
    activeTab && activePath
      ? editorStatesRef.current.get(activePath) ?? null
      : null;
  const pendingCloseTab = pendingClose
    ? tabs.find((tab) => tab.path === pendingClose) ?? null
    : null;

  const handleSaveActive = useCallback(() => {
    const path = activePathRef.current;
    if (path) void saveTab(path);
  }, [saveTab]);

  const handleReloadActive = useCallback(() => {
    const tab = tabsRef.current.find(
      (item) => item.path === activePathRef.current,
    );
    if (!tab || tab.saving) return;
    const run = () => {
      void reloadTabFromDisk(tab.path);
    };
    if (isTabDirty(tab)) {
      modal.confirm({
        title: "Загрузить файл с диска?",
        content:
          "Несохранённые изменения этого сценария будут потеряны. Файл будет прочитан заново.",
        okText: "Загрузить с диска",
        cancelText: "Отмена",
        okButtonProps: { danger: true },
        onOk: run,
      });
    } else {
      run();
    }
  }, [modal, reloadTabFromDisk]);

  const handleCloseSave = useCallback(async () => {
    if (!pendingClose) return;
    setCloseSaving(true);
    const ok = await saveTab(pendingClose);
    setCloseSaving(false);
    if (ok) {
      const path = pendingClose;
      setPendingClose(null);
      closeTabNow(path);
    } else {
      setPendingClose(null);
    }
  }, [closeTabNow, pendingClose, saveTab]);

  const handleConflictReload = useCallback(async () => {
    if (!conflict) return;
    const path = conflict.path;
    setConflict(null);
    await reloadTabFromDisk(path);
  }, [conflict, reloadTabFromDisk]);

  const handleConflictOverwrite = useCallback(async () => {
    if (!conflict) return;
    const path = conflict.path;
    setConflict(null);
    await saveTab(path, true);
  }, [conflict, saveTab]);

  const toggleDirectory = useCallback((path: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const activeDirty = activeTab ? isTabDirty(activeTab) : false;

  return (
    <div className="editor-page" data-testid="editor-page">
      <header className="editor-header">
        <div className="editor-header-copy">
          <h1 className="editor-title">
            <FileTextOutlined />
            <span>Редактор сценариев</span>
            <span className="editor-title-badge">Ren’Py</span>
          </h1>
          <span className="editor-header-sub">
            {files.length > 0
              ? `${files.length} файлов .rpy · scripts/**/*.rpy`
              : "scripts/**/*.rpy"}
          </span>
        </div>
        <div className="editor-header-actions">
          <Button
            icon={<FolderOpenOutlined />}
            onClick={openQuickOpen}
            data-testid="editor-open-file"
          >
            Открыть файл
            <kbd>Ctrl+P</kbd>
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            disabled={!activeTab || !activeDirty}
            loading={activeTab?.saving ?? false}
            onClick={handleSaveActive}
            data-testid="editor-save"
          >
            Сохранить
            <kbd>Ctrl+S</kbd>
          </Button>
        </div>
      </header>

      <div className="editor-body">
        <aside className="editor-sidebar">
          <div className="editor-sidebar-head">
            <span>СЦЕНАРИИ</span>
            <Tooltip title="Обновить список файлов">
              <Button
                type="text"
                size="small"
                icon={<ReloadOutlined />}
                loading={treeLoading}
                onClick={refreshFilesAndIndex}
                aria-label="Обновить список файлов"
              />
            </Tooltip>
          </div>
          <div className="editor-sidebar-search">
            <Input
              size="small"
              allowClear
              value={treeFilter}
              prefix={<SearchOutlined />}
              placeholder="Фильтр по имени или пути…"
              aria-label="Фильтр сценариев"
              onChange={(event) => setTreeFilter(event.target.value)}
            />
          </div>

          {treeError ? (
            <div className="editor-sidebar-error">
              <span>{treeError}</span>
              <Button
                size="small"
                type="text"
                onClick={refreshFilesAndIndex}
              >
                Повторить
              </Button>
            </div>
          ) : null}

          {treeLoading && files.length === 0 ? (
            <div className="editor-sidebar-state">
              <Spin size="small" />
              <span>Читаем список файлов…</span>
            </div>
          ) : treeFilter.trim() ? (
            <ScenarioFileList
              files={filteredFiles}
              activePath={activePath}
              dirtyPaths={dirtyPaths}
              openingPath={openingPath}
              onOpen={(path) => void openFile(path)}
              testIdPrefix="scenario-filter-file"
            />
          ) : (
            <ScenarioFileTree
              entries={tree}
              collapsed={collapsed}
              activePath={activePath}
              dirtyPaths={dirtyPaths}
              openingPath={openingPath}
              onToggleDirectory={toggleDirectory}
              onOpen={(path) => void openFile(path)}
            />
          )}

          <div className="editor-sidebar-foot">
            <span>{files.length} файлов</span>
            <span>.rpy · UTF-8</span>
          </div>
        </aside>

        <section className="editor-workspace">
          <div
            className="editor-tabs"
            role="tablist"
            aria-label="Открытые сценарии"
          >
            {tabs.map((tab) => {
              const active = tab.path === activePath;
              const dirty = isTabDirty(tab);
              return (
                <div
                  className={
                    active ? "editor-tab is-active" : "editor-tab"
                  }
                  key={tab.path}
                  onAuxClick={(event) => {
                    if (event.button === 1) {
                      event.preventDefault();
                      requestCloseTab(tab.path);
                    }
                  }}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className="editor-tab-main"
                    title={tab.path}
                    onClick={() => activateTab(tab.path)}
                  >
                    {dirty ? (
                      <span
                        className="editor-tab-dirty"
                        aria-label="Есть несохранённые изменения"
                      />
                    ) : null}
                    <span className="editor-tab-name">{tab.name}</span>
                  </button>
                  <button
                    type="button"
                    className="editor-tab-close"
                    aria-label={`Закрыть ${tab.name}`}
                    title="Закрыть вкладку (Ctrl+W)"
                    onClick={() => requestCloseTab(tab.path)}
                  >
                    <CloseOutlined />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="editor-toolbar">
            {activeTab ? (
              <>
                <span
                  className="editor-breadcrumb"
                  title={activeTab.path}
                >
                  <span className="editor-breadcrumb-root">scripts</span>
                  <span className="editor-breadcrumb-sep">/</span>
                  <span className="editor-breadcrumb-path">
                    {activeTab.path}
                  </span>
                </span>
                <div className="editor-toolbar-actions">
                  <Tooltip title="Отменить (Ctrl+Z)">
                    <Button
                      type="text"
                      size="small"
                      icon={<UndoOutlined />}
                      aria-label="Отменить"
                      onClick={() => editorHandleRef.current?.undo()}
                    />
                  </Tooltip>
                  <Tooltip title="Повторить (Ctrl+Y)">
                    <Button
                      type="text"
                      size="small"
                      icon={<RedoOutlined />}
                      aria-label="Повторить"
                      onClick={() => editorHandleRef.current?.redo()}
                    />
                  </Tooltip>
                  <span className="editor-toolbar-divider" />
                  <Tooltip title="Найти (Ctrl+F)">
                    <Button
                      type="text"
                      size="small"
                      icon={<SearchOutlined />}
                      aria-label="Найти в сценарии"
                      onClick={() => editorHandleRef.current?.openSearch()}
                    />
                  </Tooltip>
                  <Tooltip title="Найти и заменить (Ctrl+H)">
                    <Button
                      type="text"
                      size="small"
                      icon={<SwapOutlined />}
                      aria-label="Найти и заменить"
                      onClick={() => editorHandleRef.current?.openReplace()}
                    />
                  </Tooltip>
                  <Tooltip title="Подсказки по коду (Ctrl+Space)">
                    <Button
                      type="text"
                      size="small"
                      icon={<BulbOutlined />}
                      aria-label="Показать подсказки"
                      onClick={() =>
                        editorHandleRef.current?.openCompletions()
                      }
                    />
                  </Tooltip>
                  <span className="editor-toolbar-divider" />
                  <Tooltip title="Загрузить файл с диска">
                    <Button
                      type="text"
                      size="small"
                      icon={<ReloadOutlined />}
                      aria-label="Загрузить файл с диска"
                      disabled={activeTab.saving}
                      onClick={handleReloadActive}
                    />
                  </Tooltip>
                </div>
              </>
            ) : (
              <span className="editor-toolbar-empty">
                Сценарий не выбран
              </span>
            )}
          </div>

          <div className="editor-stage">
            {activeTab && activeState ? (
              <ScenarioCodeEditor
                key={`${activeTab.path}:${activeTab.revision}`}
                ref={editorHandleRef}
                initialState={activeState}
              />
            ) : (
              <div className="editor-empty">
                <div className="editor-empty-icon">
                  <FileTextOutlined />
                </div>
                <h2>Откройте сценарий</h2>
                <p>
                  Выберите файл в дереве слева или начните вводить его имя
                  в быстром открытии.
                </p>
                <Button
                  type="primary"
                  icon={<FolderOpenOutlined />}
                  onClick={openQuickOpen}
                >
                  Открыть файл
                </Button>
                <div className="editor-empty-keys">
                  <span>
                    <kbd>Ctrl+P</kbd> открыть файл
                  </span>
                  <span>
                    <kbd>Ctrl+F</kbd> поиск
                  </span>
                  <span>
                    <kbd>Ctrl+Space</kbd> подсказки
                  </span>
                  <span>
                    <kbd>Ctrl+S</kbd> сохранить
                  </span>
                </div>
              </div>
            )}
          </div>

          <footer className="editor-statusbar">
            {activeTab ? (
              <>
                <span className="editor-status-item">
                  Строка {cursorInfo.line}, столбец {cursorInfo.column}
                </span>
                {cursorInfo.selected > 0 ? (
                  <span>Выделено: {cursorInfo.selected}</span>
                ) : null}
                <span>Строк: {cursorInfo.lines}</span>
                <span className="editor-status-spacer" />
                <span
                  className={
                    activeDirty
                      ? "editor-status-state is-dirty"
                      : "editor-status-state"
                  }
                >
                  {activeTab.saving
                    ? "Сохранение…"
                    : activeDirty
                      ? "Есть несохранённые изменения"
                      : activeTab.savedAt
                        ? `Сохранено в ${formatSavedTime(activeTab.savedAt)}`
                        : "Изменений нет"}
                </span>
                <span>{formatScenarioSize(activeTab.size)}</span>
                <span>{activeTab.eol === "crlf" ? "CRLF" : "LF"}</span>
                <span>{activeTab.bom ? "UTF-8 BOM" : "UTF-8"}</span>
                <span>Ren’Py</span>
              </>
            ) : (
              <span>Готово</span>
            )}
          </footer>
        </section>
      </div>

      <Modal
        open={quickOpen}
        title="Быстрое открытие сценария"
        footer={null}
        width={680}
        onCancel={() => setQuickOpen(false)}
        className="editor-quick-modal"
      >
        <Input
          size="large"
          allowClear
          ref={quickInputRef}
          value={quickQuery}
          prefix={<SearchOutlined />}
          placeholder="Имя файла или часть пути…"
          aria-label="Быстрый поиск сценария"
          onChange={(event) => {
            setQuickQuery(event.target.value);
            setQuickIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setQuickIndex((index) =>
                Math.min(index + 1, Math.max(0, quickResults.length - 1)),
              );
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setQuickIndex((index) => Math.max(0, index - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              const selected = quickResults[quickIndex];
              if (selected) void openFile(selected.path);
            } else if (event.key === "Escape") {
              event.preventDefault();
              setQuickOpen(false);
            }
          }}
        />
        <div className="quick-open-meta">
          {quickResults.length > 0
            ? `Найдено файлов: ${quickResults.length}`
            : "Ничего не найдено"}
        </div>
        <div className="quick-open-results" role="listbox">
          {quickResults.map((file, index) => {
            const isOpen = tabs.some((tab) => tab.path === file.path);
            return (
              <button
                type="button"
                key={file.path}
                data-testid="quick-open-file"
                data-path={file.path}
                data-quick-index={index}
                role="option"
                aria-selected={index === quickIndex}
                className={
                  index === quickIndex
                    ? "quick-open-row is-selected"
                    : "quick-open-row"
                }
                onMouseEnter={() => setQuickIndex(index)}
                onClick={() => void openFile(file.path)}
              >
                <FileTextOutlined />
                <span className="quick-open-copy">
                  <span className="quick-open-name">{file.name}</span>
                  <span className="quick-open-path">{file.directory}</span>
                </span>
                {isOpen ? (
                  <span className="quick-open-open">открыт</span>
                ) : null}
                {dirtyPaths.has(file.path) ? (
                  <span className="quick-open-dirty" />
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="quick-open-hint">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> — выбор
          </span>
          <span>
            <kbd>Enter</kbd> — открыть
          </span>
          <span>
            <kbd>Esc</kbd> — закрыть
          </span>
        </div>
      </Modal>

      <Modal
        open={pendingClose !== null}
        title="Закрыть без сохранения?"
        onCancel={() => {
          if (!closeSaving) setPendingClose(null);
        }}
        mask={{ closable: !closeSaving }}
        closable={!closeSaving}
        footer={[
          <Button
            key="cancel"
            disabled={closeSaving}
            onClick={() => setPendingClose(null)}
          >
            Отмена
          </Button>,
          <Button
            key="discard"
            danger
            disabled={closeSaving}
            onClick={() => {
              if (!pendingClose) return;
              const path = pendingClose;
              setPendingClose(null);
              closeTabNow(path);
            }}
          >
            Не сохранять
          </Button>,
          <Button
            key="save"
            type="primary"
            loading={closeSaving}
            onClick={() => void handleCloseSave()}
          >
            Сохранить
          </Button>,
        ]}
      >
        <p>
          {pendingCloseTab
            ? `В сценарии «${pendingCloseTab.name}» есть несохранённые изменения.`
            : "В сценарии есть несохранённые изменения."}
        </p>
        <p className="editor-modal-note">
          Сохранить их перед закрытием вкладки?
        </p>
      </Modal>

      <Modal
        open={conflict !== null}
        title="Файл изменён на диске"
        onCancel={() => setConflict(null)}
        footer={[
          <Button key="cancel" onClick={() => setConflict(null)}>
            Отмена
          </Button>,
          <Button
            key="reload"
            danger
            onClick={() => void handleConflictReload()}
          >
            Загрузить с диска
          </Button>,
          <Button
            key="overwrite"
            type="primary"
            onClick={() => void handleConflictOverwrite()}
          >
            Перезаписать моими
          </Button>,
        ]}
      >
        <p>
          Пока сценарий был открыт в ГенШтабе, его изменили другим
          приложением.
        </p>
        <p className="editor-modal-note">
          Можно загрузить версию с диска (ваши правки в этом файле будут
          потеряны) или перезаписать файл текущим текстом из редактора.
        </p>
      </Modal>
    </div>
  );
}
