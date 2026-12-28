import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ImportOutlined,
  ReloadOutlined,
  SaveOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import {
  App,
  Button,
  Menu,
  Result,
  Spin,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useHub } from "../app/HubContext";
import { AddEdgeModal } from "../components/schemaster/AddEdgeModal";
import { SchemeBoard } from "../components/schemaster/SchemeBoard";
import { SchemeInspector } from "../components/schemaster/SchemeInspector";
import {
  SchemeReportPanel,
  SchemeStatusPanel,
  SchemeValidationPanel,
} from "../components/schemaster/SchemePanels";
import {
  dayTitle,
  daysWithNodes,
  edgesForDay,
  nodesForDay,
  visibleEdgeCount,
} from "../domain/schemaster";
import { useSchemaster } from "../hooks/useSchemaster";

type SideTab = "properties" | "validation" | "status";

export default function SchemasterPage() {
  const editor = useSchemaster();
  const { modal, message } = App.useApp();
  const { refreshStatus } = useHub();
  const [sideTab, setSideTab] = useState<SideTab>("properties");
  const [edgeModalOpen, setEdgeModalOpen] = useState(false);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (!editor.selection) return;
    setSideTab("properties");
  }, [editor.selection]);

  useEffect(() => {
    if (!editor.dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [editor.dirty]);

  const day = editor.currentDay;
  const schema = editor.schema;
  const days = useMemo(
    () => (schema ? daysWithNodes(schema) : []),
    [schema],
  );

  const openAddEdge = useCallback(() => {
    if (editor.currentDay === null || !editor.schema) return;
    const visible = nodesForDay(editor.schema, editor.currentDay).filter(
      (node) => !node.hidden,
    );
    if (visible.length < 2) {
      message.warning(
        "Для новой связи нужно хотя бы два видимых блока в этом дне.",
      );
      return;
    }
    setEdgeModalOpen(true);
  }, [editor.currentDay, editor.schema, message]);

  const handleGenerate = useCallback(() => {
    if (!schema) return;
    const run = async () => {
      const ok = await editor.generate();
      if (ok) void refreshStatus();
    };
    if (editor.sourceStale) {
      modal.confirm({
        title: "Пересобрать схему из сценария?",
        content:
          "Сценарий изменился после последней сборки. Ручные позиции, заголовки, скрытые узлы и правки стрелок сохранятся.",
        okText: "Пересобрать",
        cancelText: "Отмена",
        onOk: run,
      });
    } else if (editor.dirty) {
      modal.confirm({
        title: "Учесть несохранённые правки?",
        content:
          "В проекте есть несохранённые правки. Они будут учтены при пересборке. Продолжить?",
        okText: "Пересобрать",
        cancelText: "Отмена",
        onOk: run,
      });
    } else {
      void run();
    }
  }, [editor, modal, refreshStatus, schema]);

  const handleLoadBaked = useCallback(() => {
    if (!editor.status?.baked_exists) {
      void editor.loadBaked();
      return;
    }
    modal.confirm({
      title: "Загрузить запечённую схему из мода?",
      content:
        "Текущие ручные правки проекта будут заменены её состоянием.",
      okText: "Загрузить",
      cancelText: "Отмена",
      onOk: async () => {
        const ok = await editor.loadBaked();
        if (ok) void refreshStatus();
      },
    });
  }, [editor, modal, refreshStatus]);

  const handleSave = useCallback(() => {
    void editor.save();
  }, [editor]);

  const handleBake = useCallback(() => {
    void editor.bake();
  }, [editor]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const active = document.activeElement as HTMLElement | null;
      const inField = Boolean(
        active &&
          (active.tagName === "INPUT" ||
            active.tagName === "SELECT" ||
            active.tagName === "TEXTAREA" ||
            active.isContentEditable),
      );
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (modifier && key === "s") {
        event.preventDefault();
        if (!edgeModalOpen && !editor.busy) void editor.save();
        return;
      }
      if (edgeModalOpen || inField) return;
      if (modifier && key === "z" && !event.shiftKey) {
        event.preventDefault();
        editor.undo();
        return;
      }
      if (modifier && (key === "y" || (event.shiftKey && key === "z"))) {
        event.preventDefault();
        editor.redo();
        return;
      }
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        editor.selection?.type === "edge"
      ) {
        event.preventDefault();
        editor.deleteEdge(editor.selection.id);
        return;
      }
      if (event.key === "Escape" && editor.selection) {
        event.preventDefault();
        editor.select(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    edgeModalOpen,
    editor.busy,
    editor.deleteEdge,
    editor.redo,
    editor.save,
    editor.select,
    editor.selection,
    editor.undo,
  ]);

  if (editor.loading) {
    return (
      <div className="scheme-page" data-testid="schemaster-page">
        <div className="loading-state scheme-loading">
          <Spin />
          <span>Загрузка схемы…</span>
        </div>
      </div>
    );
  }

  if (editor.error || !schema || !editor.status) {
    return (
      <div className="scheme-page" data-testid="schemaster-page">
        <Result
          status="warning"
          title="СхемМастер не загрузился"
          subTitle={editor.error ?? "Сервер не вернул схему."}
          extra={
            <Button type="primary" onClick={() => void editor.load()}>
              Повторить
            </Button>
          }
        />
      </div>
    );
  }

  if (day === null) {
    return (
      <div className="scheme-page" data-testid="schemaster-page">
        <Result
          status="info"
          title="В схеме пока нет узлов"
          subTitle="Запустите обновление из сценария, чтобы собрать первый день."
          extra={
            <Button type="primary" onClick={handleGenerate}>
              Обновить из сценария
            </Button>
          }
        />
      </div>
    );
  }

  const totalVisible = Object.values(schema.nodes).filter(
    (node) => !node.hidden,
  ).length;
  const dayItems = days.map((dayNumber) => {
    const nodes = nodesForDay(schema, dayNumber);
    const visible = nodes.filter((node) => !node.hidden).length;
    const edges = visibleEdgeCount(schema, edgesForDay(schema, dayNumber));
    return {
      key: String(dayNumber),
      label: (
        <span className="scheme-day-entry">
          <span className="scheme-day-name">
            <span className="scheme-day-mark">
              {dayNumber === 0 ? "П" : dayNumber}
            </span>
            {dayTitle(dayNumber)}
          </span>
          <span className="scheme-day-count">
            {visible} узл. · {edges} св.
          </span>
        </span>
      ),
    };
  });

  const chips = [
    editor.dirty
      ? { color: "warning", text: "Есть несохранённые правки" }
      : { color: "success", text: "Проект сохранён" },
    editor.sourceStale
      ? { color: "warning", text: "Сценарий обновлён — нужна пересборка" }
      : { color: "success", text: "Исходники совпадают" },
    !editor.status.baked_exists
      ? { color: "warning", text: "В моде ещё нет запечённой схемы" }
      : editor.bakedCurrent
        ? { color: "success", text: "В моде актуальная схема" }
        : { color: "warning", text: "В моде другая версия схемы" },
  ];
  const issueCount = schema.validation?.length ?? 0;

  return (
    <div className="scheme-page" data-testid="schemaster-page">
      <header className="scheme-header">
        <div className="scheme-header-top">
          <div className="scheme-header-title">
            <Typography.Title level={4}>СхемМастер</Typography.Title>
            <span className="scheme-header-sub">
              Визуальный редактор схемы прохождений
            </span>
          </div>
          <div className="scheme-header-actions">
            <Tooltip title="Пересобрать схему из .rpy. Ручные позиции, заголовки и стрелки сохраняются.">
              <Button
                size="small"
                icon={<ReloadOutlined />}
                disabled={editor.busy}
                data-testid="schemaster-generate"
                onClick={handleGenerate}
              >
                Из сценария
              </Button>
            </Tooltip>
            <Tooltip title="Взять запечённую схему из мода и заменить ею текущий проект.">
              <Button
                size="small"
                icon={<ImportOutlined />}
                disabled={editor.busy}
                data-testid="schemaster-load-baked"
                onClick={handleLoadBaked}
              >
                Из мода
              </Button>
            </Tooltip>
            <Tooltip title="Ctrl+S. Сохранить рабочий проект (мод не меняется).">
              <Button
                size="small"
                icon={<SaveOutlined />}
                disabled={editor.busy}
                data-testid="schemaster-save"
                onClick={handleSave}
              >
                Сохранить
              </Button>
            </Tooltip>
            <Tooltip title="Записать готовую схему с раскладкой в файл мода.">
              <Button
                size="small"
                type="primary"
                icon={<ThunderboltOutlined />}
                disabled={editor.busy}
                data-testid="schemaster-bake"
                onClick={handleBake}
              >
                Запечь
              </Button>
            </Tooltip>
          </div>
        </div>
        <div className="scheme-chips" aria-live="polite">
          {chips.map((chip) => (
            <Tag color={chip.color} key={chip.text}>
              {chip.text}
            </Tag>
          ))}
        </div>
      </header>

      <div className="scheme-body">
        <aside className="scheme-days" aria-label="Дни сюжета">
          <div className="scheme-panel-head">
            <span>Дни</span>
            <span className="scheme-muted">{totalVisible} узлов</span>
          </div>
          <Menu
            mode="inline"
            theme="dark"
            className="scheme-day-menu"
            selectedKeys={[String(day)]}
            items={dayItems}
            onClick={({ key }) => editor.switchDay(Number(key))}
          />
          <div className="scheme-days-note">
            Выберите день. Схема откроется целиком, даже если блоки не
            помещаются в окно.
          </div>
        </aside>

        <SchemeBoard
          schema={schema}
          day={day}
          selection={editor.selection}
          busy={editor.busy}
          busyText={editor.busyText}
          fitVersion={editor.fitVersion}
          canUndo={editor.canUndo}
          canRedo={editor.canRedo}
          onSelect={editor.select}
          onUndo={editor.undo}
          onRedo={editor.redo}
          onMoveNode={editor.moveNode}
          onAutoLayout={editor.autoLayoutDay}
          onAddEdge={openAddEdge}
        />

        <aside className="scheme-side" aria-label="Свойства и состояние схемы">
          <Tabs
            size="small"
            className="scheme-tabs"
            activeKey={sideTab}
            onChange={(key) => setSideTab(key as SideTab)}
            items={[
              {
                key: "properties",
                label: "Свойства",
                children: (
                  <div className="scheme-tab-scroll">
                    <SchemeInspector
                      schema={schema}
                      selection={editor.selection}
                      busy={editor.busy}
                      onSelect={editor.select}
                      onMoveNode={editor.moveNode}
                      onResetNodePosition={editor.resetNodePosition}
                      onSetNodeTitle={editor.setNodeTitle}
                      onResetNodeTitle={editor.resetNodeTitle}
                      onSetNodeHidden={editor.setNodeHidden}
                      onEditEdge={editor.editEdge}
                      onDeleteEdge={editor.deleteEdge}
                      onRevertEdge={editor.revertManualEdge}
                    />
                  </div>
                ),
              },
              {
                key: "validation",
                label: issueCount > 0 ? `Проверка (${issueCount})` : "Проверка",
                children: (
                  <div className="scheme-tab-scroll">
                    <SchemeValidationPanel issues={schema.validation} />
                  </div>
                ),
              },
              {
                key: "status",
                label: "Статус",
                children: (
                  <div className="scheme-tab-scroll">
                    <h4 className="scheme-side-title">Состояние</h4>
                    <SchemeStatusPanel
                      schema={schema}
                      status={editor.status}
                      dirty={editor.dirty}
                      sourceStale={editor.sourceStale}
                      bakedCurrent={editor.bakedCurrent}
                    />
                    <h4 className="scheme-side-title">Последняя сборка</h4>
                    <SchemeReportPanel schema={schema} />
                  </div>
                ),
              },
            ]}
          />
        </aside>
      </div>

      <AddEdgeModal
        open={edgeModalOpen}
        day={day}
        schema={schema}
        busy={editor.busy}
        onCancel={() => setEdgeModalOpen(false)}
        onAdd={editor.addEdge}
      />
    </div>
  );
}
