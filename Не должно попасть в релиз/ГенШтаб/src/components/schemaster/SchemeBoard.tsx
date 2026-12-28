import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AimOutlined,
  PlusOutlined,
  RedoOutlined,
  ReloadOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { Button, Empty, Spin, Tooltip } from "antd";
import type {
  SchemeDocument,
  SchemeEdge,
  SchemeLayoutNode,
  SchemePoint,
} from "../../../shared/api";
import {
  dayTitle,
  edgesForDay,
  geometryKey,
  nodesForDay,
  sourceIsGrouped,
  visibleEdgeCount,
} from "../../domain/schemaster";
import type { SchemeSelection } from "../../hooks/useSchemaster";
import { SchemeNodeCard } from "./SchemeNodeCard";

interface SchemeBoardProps {
  schema: SchemeDocument;
  day: number;
  selection: SchemeSelection | null;
  busy: boolean;
  busyText: string;
  fitVersion: number;
  canUndo: boolean;
  canRedo: boolean;
  onSelect(selection: SchemeSelection | null): void;
  onUndo(): void;
  onRedo(): void;
  onMoveNode(nodeId: string, x: number, y: number): void;
  onAutoLayout(day: number): Promise<boolean>;
  onAddEdge(): void;
}

type View = { x: number; y: number; scale: number };

type Interaction =
  | {
      kind: "pan";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      moved: boolean;
    }
  | {
      kind: "node";
      pointerId: number;
      id: string;
      day: number;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      x: number;
      y: number;
      moved: boolean;
    };

function arrowPolygon(
  port: SchemePoint | undefined,
  target: SchemeLayoutNode | undefined,
): string {
  if (!port || !target) return "";
  const cx = target.x + target.w / 2;
  const cy = target.y + target.h / 2;
  const dx = cx - port[0];
  const dy = cy - port[1];
  let ux = 0;
  let uy = 0;
  if (Math.abs(dx) >= Math.abs(dy)) {
    ux = dx >= 0 ? 1 : -1;
  } else {
    uy = dy >= 0 ? 1 : -1;
  }
  const tipX = port[0] + ux * 3;
  const tipY = port[1] + uy * 3;
  const baseX = port[0] - ux * 7;
  const baseY = port[1] - uy * 7;
  const px = -uy;
  const py = ux;
  const points = [
    [tipX, tipY],
    [baseX + px * 5, baseY + py * 5],
    [baseX - px * 5, baseY - py * 5],
  ];
  return points
    .map((item) => `${item[0].toFixed(1)},${item[1].toFixed(1)}`)
    .join(" ");
}

export function SchemeBoard({
  schema,
  day,
  selection,
  busy,
  busyText,
  fitVersion,
  canUndo,
  canRedo,
  onSelect,
  onUndo,
  onRedo,
  onMoveNode,
  onAutoLayout,
  onAddEdge,
}: SchemeBoardProps) {
  const layout = schema.layouts?.[String(day)] ?? null;
  const dayNodes = useMemo(() => nodesForDay(schema, day), [schema, day]);
  const dayEdges = useMemo(() => edgesForDay(schema, day), [schema, day]);
  const visibleEdges = visibleEdgeCount(schema, dayEdges);
  const visibleNodes = dayNodes.filter((node) => !node.hidden).length;

  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setViewState] = useState<View>({ x: 0, y: 0, scale: 0.75 });
  const viewRef = useRef(view);
  const applyView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  const [drag, setDrag] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [panning, setPanning] = useState(false);
  const [autoLayoutPending, setAutoLayoutPending] = useState(false);
  const interactionRef = useRef<Interaction | null>(null);
  const fittedDayRef = useRef<number | null>(null);
  const fitVersionRef = useRef(fitVersion);
  const callbacksRef = useRef({ onSelect, onMoveNode });
  callbacksRef.current = { onSelect, onMoveNode };

  const fitView = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || !layout) return;
    const rect = viewport.getBoundingClientRect();
    const availableWidth = Math.max(200, rect.width - 44);
    const availableHeight = Math.max(160, rect.height - 44);
    const scale = Math.max(
      0.12,
      Math.min(
        1,
        Math.min(availableWidth / layout.width, availableHeight / layout.height),
      ),
    );
    applyView({
      scale,
      x: Math.round((rect.width - layout.width * scale) / 2),
      y: Math.round((rect.height - layout.height * scale) / 2),
    });
  }, [applyView, layout]);
  const fitViewRef = useRef(fitView);
  fitViewRef.current = fitView;

  /* Первичная подгонка дня и повторная — после отмены/повтора. */
  useEffect(() => {
    if (!layout || fittedDayRef.current === day) return;
    fittedDayRef.current = day;
    const frame = requestAnimationFrame(() => fitViewRef.current());
    return () => cancelAnimationFrame(frame);
  }, [day, layout]);

  useEffect(() => {
    if (fitVersionRef.current === fitVersion) return;
    fitVersionRef.current = fitVersion;
    const frame = requestAnimationFrame(() => fitViewRef.current());
    return () => cancelAnimationFrame(frame);
  }, [fitVersion]);

  /* Колесо меняет масштаб относительно указателя. */
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !layout) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const pointerX = event.clientX - rect.left;
      const pointerY = event.clientY - rect.top;
      const previous = viewRef.current;
      const worldX = (pointerX - previous.x) / previous.scale;
      const worldY = (pointerY - previous.y) / previous.scale;
      const factor = Math.exp(-event.deltaY * 0.0012);
      const nextScale = Math.max(
        0.12,
        Math.min(2.6, previous.scale * factor),
      );
      applyView({
        x: pointerX - worldX * nextScale,
        y: pointerY - worldY * nextScale,
        scale: nextScale,
      });
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [applyView, layout]);

  /* Перетаскивание блока и панорама поля. */
  useEffect(() => {
    const handleMove = (event: PointerEvent) => {
      const interaction = interactionRef.current;
      if (!interaction || event.pointerId !== interaction.pointerId) return;
      if (interaction.kind === "pan") {
        const dx = event.clientX - interaction.startClientX;
        const dy = event.clientY - interaction.startClientY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) interaction.moved = true;
        applyView({
          scale: viewRef.current.scale,
          x: interaction.startX + dx,
          y: interaction.startY + dy,
        });
        return;
      }
      const dx = (event.clientX - interaction.startClientX) / viewRef.current.scale;
      const dy = (event.clientY - interaction.startClientY) / viewRef.current.scale;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) interaction.moved = true;
      if (!interaction.moved) return;
      const snap = 5;
      interaction.x = Math.round((interaction.origX + dx) / snap) * snap;
      interaction.y = Math.round((interaction.origY + dy) / snap) * snap;
      setDrag({ id: interaction.id, x: interaction.x, y: interaction.y });
      event.preventDefault();
    };
    const handleUp = (event: PointerEvent) => {
      const interaction = interactionRef.current;
      if (!interaction || event.pointerId !== interaction.pointerId) return;
      interactionRef.current = null;
      if (interaction.kind === "pan") {
        setPanning(false);
        if (!interaction.moved && event.button === 0) {
          callbacksRef.current.onSelect(null);
        }
        return;
      }
      setDrag(null);
      if (interaction.moved) {
        callbacksRef.current.onMoveNode(
          interaction.id,
          interaction.x,
          interaction.y,
        );
      }
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [applyView]);

  const handleNodePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>, nodeId: string) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      const rect = layout?.nodes?.[nodeId];
      callbacksRef.current.onSelect({ type: "node", id: nodeId });
      if (busy || !rect || !layout) return;
      event.preventDefault();
      interactionRef.current = {
        kind: "node",
        pointerId: event.pointerId,
        id: nodeId,
        day,
        startClientX: event.clientX,
        startClientY: event.clientY,
        origX: rect.x,
        origY: rect.y,
        x: rect.x,
        y: rect.y,
        moved: false,
      };
    },
    [busy, day, layout],
  );

  const handleViewportPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0 && event.button !== 1) return;
    if (interactionRef.current) return;
    event.preventDefault();
    interactionRef.current = {
      kind: "pan",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: viewRef.current.x,
      startY: viewRef.current.y,
      moved: false,
    };
    setPanning(true);
  };

  const handleAutoLayout = async () => {
    setAutoLayoutPending(true);
    try {
      const ok = await onAutoLayout(day);
      if (ok) requestAnimationFrame(() => fitViewRef.current());
    } finally {
      setAutoLayoutPending(false);
    }
  };

  const nodeMap = new Map(dayNodes.map((node) => [node.id, node]));
  const edgeByKey = new Map<string, SchemeEdge>();
  for (const edge of dayEdges) {
    const source = nodeMap.get(edge.from);
    const target = nodeMap.get(edge.to);
    if (!source || !target || source.hidden || target.hidden) continue;
    edgeByKey.set(geometryKey(edge, sourceIsGrouped(source)), edge);
  }
  const layoutNodes = layout?.nodes ?? {};

  const stubs = layout
    ? dayNodes.flatMap((node) => {
        if (
          node.hidden ||
          node.type !== "choice" ||
          node.branching === false
        ) {
          return [];
        }
        const rect = layoutNodes[node.id];
        if (!rect) return [];
        const outgoing = new Set<string>();
        for (const edge of dayEdges) {
          if (
            edge.from === node.id &&
            edge.option !== null &&
            edge.option !== undefined
          ) {
            const target = nodeMap.get(edge.to);
            if (target && !target.hidden) outgoing.add(String(edge.option));
          }
        }
        return (node.options ?? []).flatMap((option, index) => {
          if (outgoing.has(String(option.key))) return [];
          const startX = rect.x + rect.w;
          const rowCenter = rect.y + 88 + index * 38 + 12;
          return [
            <g
              className="scheme-stub-group"
              key={`${node.id}:${option.key}:${index}`}
            >
              <line
                className="scheme-stub-line"
                x1={startX}
                y1={rowCenter}
                x2={startX + 30}
                y2={rowCenter}
              />
              <rect
                className="scheme-stub-box"
                x={startX + 30}
                y={rowCenter - 8}
                width={16}
                height={16}
                rx={1}
              />
              <text
                className="scheme-stub-mark"
                x={startX + 35}
                y={rowCenter + 4}
              >
                ?
              </text>
            </g>,
          ];
        });
      })
    : [];

  const routes =
    layout?.routes?.flatMap((route, routeIndex) => {
      const edge = edgeByKey.get(
        geometryKey(route, Boolean(route.grouped)),
      );
      if (!edge) return [];
      const targetNode = nodeMap.get(edge.to);
      if (!targetNode) return [];
      const targetRect = layoutNodes[targetNode.id];
      const selected =
        selection?.type === "edge" && selection.id === edge.id;
      return [
        <g
          key={`${edge.id}:${routeIndex}`}
          className={[
            "scheme-edge-group",
            edge.manual ? "is-manual" : "",
            selected ? "is-selected" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          data-edge-id={edge.id}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() =>
            callbacksRef.current.onSelect({ type: "edge", id: edge.id })
          }
        >
          {(route.segments ?? []).map((segment, index) => {
            const [x, y, w, h, orient] = segment;
            let x1: number;
            let y1: number;
            let x2: number;
            let y2: number;
            if (orient === "h") {
              x1 = x;
              x2 = x + w;
              y1 = y2 = y + h / 2;
            } else {
              x1 = x2 = x + w / 2;
              y1 = y;
              y2 = y + h;
            }
            return (
              <Fragment key={index}>
                <line
                  className="scheme-edge-visible"
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                />
                <line
                  className="scheme-edge-hit"
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                />
              </Fragment>
            );
          })}
          {(route.bridges ?? []).map((bridge, index) => (
            <path
              key={index}
              className="scheme-edge-bridge"
              d={`M ${bridge[0]} ${bridge[1] + bridge[3]} Q ${
                bridge[0] + bridge[2] / 2
              } ${bridge[1] - 7} ${bridge[0] + bridge[2]} ${
                bridge[1] + bridge[3]
              }`}
            />
          ))}
          {route.target_port && targetRect ? (
            <polygon
              className="scheme-edge-arrow"
              points={arrowPolygon(route.target_port, targetRect)}
            />
          ) : null}
        </g>,
      ];
    }) ?? [];

  const empty = dayNodes.length === 0 || !layout;

  return (
    <section className="scheme-board" aria-label="Поле схемы">
      <div className="scheme-board-head">
        <div className="scheme-board-title">
          <div className="scheme-eyebrow">
            СХЕМА · {String(day).padStart(2, "0")}
          </div>
          <div className="scheme-day-title">{dayTitle(day)}</div>
          <div className="scheme-day-summary">
            Видимых узлов: {visibleNodes}
            {dayNodes.length !== visibleNodes
              ? ` (скрыто ${dayNodes.length - visibleNodes})`
              : ""}{" "}
            · стрелок: {visibleEdges}
          </div>
        </div>
        <div className="scheme-board-actions">
          <Tooltip title="Отменить последнее изменение">
            <Button
              size="small"
              icon={<UndoOutlined />}
              aria-label="Отменить"
              disabled={!canUndo || busy}
              onClick={onUndo}
            />
          </Tooltip>
          <Tooltip title="Повторить отменённое">
            <Button
              size="small"
              icon={<RedoOutlined />}
              aria-label="Повторить"
              disabled={!canRedo || busy}
              onClick={onRedo}
            />
          </Tooltip>
          <Button
            size="small"
            icon={<AimOutlined />}
            onClick={fitView}
          >
            Показать всё
          </Button>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={autoLayoutPending}
            disabled={busy}
            onClick={() => void handleAutoLayout()}
          >
            Авторасстановка
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            disabled={busy}
            onClick={onAddEdge}
          >
            Связь
          </Button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={[
          "scheme-viewport",
          panning ? "is-panning" : "",
          busy ? "is-busy" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        data-testid="scheme-viewport"
        tabIndex={0}
        aria-label="Поле схемы"
        onPointerDown={handleViewportPointerDown}
      >
        {layout ? (
          <div
            className="scheme-world"
            style={{
              width: layout.width,
              height: layout.height,
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            }}
          >
            <svg
              className="scheme-edges-svg"
              xmlns="http://www.w3.org/2000/svg"
              width={layout.width}
              height={layout.height}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              aria-hidden="true"
            >
              {stubs}
              {routes}
            </svg>
            <div className="scheme-nodes-layer">
              {dayNodes.map((node) => {
                const rect = layoutNodes[node.id];
                if (!rect) return null;
                const effectiveRect =
                  drag?.id === node.id
                    ? { ...rect, x: drag.x, y: drag.y }
                    : rect;
                return (
                  <SchemeNodeCard
                    key={node.id}
                    schema={schema}
                    node={node}
                    rect={effectiveRect}
                    selected={
                      selection?.type === "node" && selection.id === node.id
                    }
                    dragging={drag?.id === node.id}
                    onPointerDown={handleNodePointerDown}
                  />
                );
              })}
            </div>
          </div>
        ) : null}

        {empty ? (
          <div className="scheme-empty">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="В этот день пока нет узлов"
            />
          </div>
        ) : null}

        <div className="scheme-zoom-badge" aria-label="Масштаб">
          {Math.round(view.scale * 100)}%
        </div>
        {busy ? (
          <div className="scheme-busy" role="status">
            <Spin size="small" />
            <span>{busyText || "Выполняю…"}</span>
          </div>
        ) : null}
      </div>

      <div className="scheme-help">
        <span>
          <b>Колесо</b> — масштаб
        </span>
        <span>
          <b>Пустое место</b> — панорама
        </span>
        <span>
          <b>Блок</b> — перетащить
        </span>
        <span>
          <b>Линия</b> — выбрать
        </span>
        <span>
          <b>Ctrl+Z / Ctrl+Y</b> — отмена и повтор
        </span>
      </div>
    </section>
  );
}
