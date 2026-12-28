import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Empty,
  Input,
  InputNumber,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from "antd";
import type { SchemeDocument } from "../../../shared/api";
import {
  NODE_TYPE_LABELS,
  nodeSourceText,
  shortText,
} from "../../domain/schemaster";
import type { SchemeSelection } from "../../hooks/useSchemaster";

interface SchemeInspectorProps {
  schema: SchemeDocument;
  selection: SchemeSelection | null;
  busy: boolean;
  onSelect(selection: SchemeSelection | null): void;
  onMoveNode(nodeId: string, x: number, y: number): void;
  onResetNodePosition(nodeId: string): void;
  onSetNodeTitle(nodeId: string, value: string): void;
  onResetNodeTitle(nodeId: string): void;
  onSetNodeHidden(nodeId: string, hide: boolean): void;
  onEditEdge(
    edgeId: string,
    from: string,
    to: string,
    option: string | null,
  ): string;
  onDeleteEdge(edgeId: string): void;
  onRevertEdge(edgeId: string): void;
}

export function SchemeInspector({
  schema,
  selection,
  busy,
  onSelect,
  onMoveNode,
  onResetNodePosition,
  onSetNodeTitle,
  onResetNodeTitle,
  onSetNodeHidden,
  onEditEdge,
  onDeleteEdge,
  onRevertEdge,
}: SchemeInspectorProps) {
  const node =
    selection?.type === "node" ? schema.nodes[selection.id] : undefined;
  const edge =
    selection?.type === "edge" ? schema.edges[selection.id] : undefined;
  const rect =
    node && node.day !== undefined
      ? schema.layouts?.[String(node.day)]?.nodes?.[node.id]
      : undefined;

  const dayNodes = useMemo(
    () =>
      node
        ? Object.values(schema.nodes)
            .filter((item) => Number(item.day) === Number(node.day))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        : edge
          ? Object.values(schema.nodes)
              .filter((item) => Number(item.day) === Number(edge.day))
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
          : [],
    [edge, node, schema.nodes],
  );

  const [x, setX] = useState<number | null>(null);
  const [y, setY] = useState<number | null>(null);
  const [positionError, setPositionError] = useState("");
  const [title, setTitle] = useState("");
  const [edgeFrom, setEdgeFrom] = useState("");
  const [edgeTo, setEdgeTo] = useState("");
  const [edgeOption, setEdgeOption] = useState("");
  const [edgeError, setEdgeError] = useState("");

  useEffect(() => {
    if (!node) return;
    setX(rect?.x ?? 0);
    setY(rect?.y ?? 0);
    setPositionError("");
  }, [node?.id, rect?.x, rect?.y]);

  useEffect(() => {
    if (node) setTitle(node.title ?? "");
  }, [node?.id, node?.title]);

  useEffect(() => {
    if (!edge) return;
    setEdgeFrom(edge.from);
    setEdgeTo(edge.to);
    setEdgeOption(edge.option === null ? "" : String(edge.option));
    setEdgeError("");
  }, [edge?.id, edge?.from, edge?.to, edge?.option]);

  useEffect(() => {
    setEdgeError("");
  }, [edgeFrom, edgeTo, edgeOption]);

  if (!selection) {
    const dayCount = Object.keys(schema.nodes).length;
    return (
      <div className="scheme-insp-empty">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Блок или стрелка не выбраны"
        />
        <Typography.Paragraph type="secondary">
          Выберите блок или стрелку на поле. Блок можно перетаскивать, менять
          его заголовок и скрывать из игры. У стрелки можно поменять начало,
          конец и вариант выбора.
        </Typography.Paragraph>
        <div className="scheme-insp-hint">
          В схеме {dayCount} блоков.
        </div>
      </div>
    );
  }

  if (selection.type === "node") {
    if (!node) {
      return (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Блок больше не существует"
        />
      );
    }
    const applyPosition = () => {
      if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
        setPositionError("Координаты должны быть числами.");
        return;
      }
      setPositionError("");
      onMoveNode(node.id, Math.round(x), Math.round(y));
    };
    return (
      <div className="scheme-inspector">
        <div className="scheme-insp-card">
          <div className="scheme-insp-tags">
            <Tag color="gold">
              {NODE_TYPE_LABELS[node.type] ?? "СОБЫТИЕ"}
            </Tag>
            {node.branching === false ? <Tag>ЛОКАЛЬНЫЙ</Tag> : null}
            {node.hidden ? <Tag color="red">СКРЫТ</Tag> : null}
          </div>
          <div className="scheme-insp-title" title={node.title}>
            {node.title}
          </div>
          <div className="scheme-insp-meta">
            <div>
              <b>ID:</b> <code>{node.id}</code>
            </div>
            <div>
              <b>Источник:</b> {nodeSourceText(node)}
            </div>
            <div>
              <b>Метка:</b> {node.label || "—"}
            </div>
            {node.type === "choice" ? (
              <div>
                <b>Вариантов:</b> {(node.options ?? []).length}
                {node.branching === false ? " · локальный выбор" : ""}
              </div>
            ) : null}
          </div>
        </div>

        <div className="scheme-insp-card">
          <div className="scheme-insp-section-title">Позиция</div>
          <div className="scheme-coord-row">
            <label>
              <span>X</span>
              <InputNumber
                size="small"
                value={x}
                step={1}
                disabled={busy}
                onChange={(value) => setX(value)}
              />
            </label>
            <label>
              <span>Y</span>
              <InputNumber
                size="small"
                value={y}
                step={1}
                disabled={busy}
                onChange={(value) => setY(value)}
              />
            </label>
          </div>
          {positionError ? (
            <Alert type="error" showIcon message={positionError} />
          ) : null}
          <Space wrap size={6} className="scheme-insp-buttons">
            <Button size="small" disabled={busy} onClick={applyPosition}>
              Применить
            </Button>
            <Button
              size="small"
              disabled={busy}
              onClick={() => onResetNodePosition(node.id)}
            >
              Сбросить
            </Button>
          </Space>
          <div className="scheme-mini-note">
            Позиция сохраняется как ручная правка и переживает пересборку из
            сценария. Блок можно перетаскивать мышью.
          </div>
        </div>

        <div className="scheme-insp-card">
          <div className="scheme-insp-section-title">Заголовок</div>
          <Input
            size="small"
            value={title}
            disabled={busy}
            placeholder={node.original_title || ""}
            aria-label="Заголовок блока"
            onChange={(event) => setTitle(event.target.value)}
            onPressEnter={() => onSetNodeTitle(node.id, title)}
          />
          <Space wrap size={6} className="scheme-insp-buttons">
            <Button
              size="small"
              disabled={busy}
              onClick={() => onSetNodeTitle(node.id, title)}
            >
              Применить
            </Button>
            <Button
              size="small"
              disabled={busy || !node.title_overridden}
              onClick={() => onResetNodeTitle(node.id)}
            >
              Из сценария
            </Button>
          </Space>
          <div className="scheme-mini-note">
            Пустое поле вернёт заголовок, сгенерированный из сценария.
          </div>
        </div>

        <div className="scheme-insp-card">
          <div className="scheme-insp-section-title">Видимость</div>
          <label className="scheme-switch-row">
            <Switch
              size="small"
              checked={Boolean(node.hidden)}
              disabled={busy}
              onChange={(checked) => onSetNodeHidden(node.id, checked)}
            />
            <span>Скрыть узел из игры</span>
          </label>
          <div className="scheme-mini-note">
            Скрытый блок остаётся в проекте, но игра его не покажет. Связанные
            с ним стрелки тоже не рисуются, пока блок скрыт.
          </div>
        </div>
      </div>
    );
  }

  if (!edge) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="Связь больше не существует"
      />
    );
  }

  const sourceNode = schema.nodes[edgeFrom];
  const targetNodes = dayNodes.filter(
    (item) => !item.hidden || item.id === edge.from || item.id === edge.to,
  );
  const optionValues =
    sourceNode?.type === "choice"
      ? (sourceNode.options ?? []).map((option) => ({
          value: String(option.key),
          label: `${option.key} — ${shortText(option.title, 34)}`,
        }))
      : [];
  if (
    sourceNode?.type === "choice" &&
    edge.from === edgeFrom &&
    edge.option !== null &&
    edge.option !== undefined &&
    !optionValues.some((item) => item.value === String(edge.option))
  ) {
    optionValues.push({
      value: String(edge.option),
      label: `${String(edge.option)} (нет в вариантах)`,
    });
  }
  if (sourceNode?.type === "choice") {
    optionValues.unshift({
      value: "",
      label: "— без привязки к варианту —",
    });
  }

  const handleFromChange = (value: string) => {
    setEdgeFrom(value);
    const source = schema.nodes[value];
    if (source?.type !== "choice") {
      setEdgeOption("");
      return;
    }
    const keys = (source.options ?? []).map((option) => String(option.key));
    setEdgeOption((previous) => (keys.includes(previous) ? previous : ""));
  };

  const applyEdge = () => {
    if (busy) return;
    const option =
      sourceNode?.type === "choice" && edgeOption !== "" ? edgeOption : null;
    const error = onEditEdge(edge.id, edgeFrom, edgeTo, option);
    setEdgeError(error);
  };

  const sourceTitle = schema.nodes[edge.from]?.title || edge.from;
  const targetTitle = schema.nodes[edge.to]?.title || edge.to;

  return (
    <div className="scheme-inspector">
      <div className="scheme-insp-card">
        <div className="scheme-insp-tags">
          <Tag color={edge.manual ? "gold" : "blue"}>
            {edge.manual ? "РУЧНАЯ" : "АВТО"}
          </Tag>
          {edge.manual ? <Tag>ПРАВКА</Tag> : null}
          {edge.manual && edge.replaces?.length ? <Tag>ЗАМЕНА</Tag> : null}
        </div>
        <div className="scheme-insp-title" title={`${sourceTitle} → ${targetTitle}`}>
          {shortText(sourceTitle, 40)} → {shortText(targetTitle, 40)}
        </div>
        <div className="scheme-insp-meta">
          <div>
            <b>ID:</b> <code>{edge.id}</code>
          </div>
          <div>
            <b>Тип:</b>{" "}
            {edge.manual
              ? "ручная стрелка"
              : `автоматическая${
                  (edge.collapsed_from ?? []).length > 1
                    ? ` (объединяет ${(edge.collapsed_from ?? []).length} перехода)`
                    : ""
                }`}
          </div>
        </div>
      </div>

      <div className="scheme-insp-card">
        <div className="scheme-insp-section-title">Параметры связи</div>
        <label className="scheme-field">
          <span>Откуда</span>
          <Select
            size="small"
            value={edgeFrom}
            disabled={busy}
            options={targetNodes.map((item) => ({
              value: item.id,
              label: `${shortText(item.title || item.id, 44)}${
                item.hidden ? " (скрыт)" : ""
              }`,
            }))}
            onChange={handleFromChange}
          />
        </label>
        <label className="scheme-field">
          <span>Куда</span>
          <Select
            size="small"
            value={edgeTo}
            disabled={busy}
            options={targetNodes.map((item) => ({
              value: item.id,
              label: `${shortText(item.title || item.id, 44)}${
                item.hidden ? " (скрыт)" : ""
              }`,
            }))}
            onChange={setEdgeTo}
          />
        </label>
        <label className="scheme-field">
          <span>Вариант выбора</span>
          <Select
            size="small"
            value={sourceNode?.type === "choice" ? edgeOption : ""}
            disabled={busy || sourceNode?.type !== "choice"}
            options={
              optionValues.length
                ? optionValues
                : [{ value: "", label: "— не используется —" }]
            }
            onChange={setEdgeOption}
          />
        </label>
        {edgeError ? (
          <Alert type="error" showIcon message={edgeError} />
        ) : null}
        <Space wrap size={6} className="scheme-insp-buttons">
          <Button
            size="small"
            type="primary"
            disabled={busy}
            onClick={applyEdge}
          >
            Применить
          </Button>
          <Button
            size="small"
            disabled={busy}
            onClick={() => onDeleteEdge(edge.id)}
          >
            Удалить
          </Button>
          <Button size="small" onClick={() => onSelect(null)}>
            Снять выделение
          </Button>
        </Space>
        {edge.manual && edge.replaces?.length ? (
          <Button
            size="small"
            disabled={busy}
            onClick={() => onRevertEdge(edge.id)}
          >
            Вернуть как в сценарии
          </Button>
        ) : null}
        <div className="scheme-mini-note">
          Изменение автоматической стрелки превращает её в ручную и
          запоминается. После пересборки из сценария ручная стрелка останется,
          пока существуют её блоки.
        </div>
      </div>
    </div>
  );
}
