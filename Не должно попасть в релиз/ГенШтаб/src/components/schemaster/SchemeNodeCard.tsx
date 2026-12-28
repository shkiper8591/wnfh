import type {
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import type {
  SchemeDocument,
  SchemeLayoutNode,
  SchemeNode,
} from "../../../shared/api";
import {
  characterInfo,
  characterKeyOrder,
  flagText,
  nodeTypeLabel,
  optionEffectText,
  shortText,
} from "../../domain/schemaster";

interface SchemeNodeCardProps {
  schema: SchemeDocument;
  node: SchemeNode;
  rect: SchemeLayoutNode;
  selected: boolean;
  dragging: boolean;
  onPointerDown: (
    event: ReactPointerEvent<HTMLDivElement>,
    nodeId: string,
  ) => void;
}

export function SchemeNodeCard({
  schema,
  node,
  rect,
  selected,
  dragging,
  onPointerDown,
}: SchemeNodeCardProps) {
  const type = node.type;
  let body: ReactNode;

  if (type === "choice") {
    body = (
      <>
        <div className="scheme-node-title" title={node.title}>
          {shortText(node.title, 92)}
        </div>
        <div className="scheme-node-choice-rows">
          {(node.options ?? []).map((option, index) => (
            <div className="scheme-node-option" key={option.key ?? index}>
              <div className="scheme-node-option-label">
                {shortText(option.title, 40)}
              </div>
              <div className="scheme-node-option-effect">
                {optionEffectText(schema, option)}
              </div>
            </div>
          ))}
        </div>
      </>
    );
  } else if (type === "flag") {
    body = (
      <>
        <div className="scheme-node-title" title={node.title}>
          {shortText(`Флаг: ${node.flag ?? ""}`, 42)}
        </div>
        <div className="scheme-node-value">
          Значение: {flagText(node.value)}
        </div>
      </>
    );
  } else if (type === "points") {
    const influence = node.influence ?? {};
    const tags = characterKeyOrder(schema, influence).filter((tag) =>
      Number.parseInt(String(influence[tag]), 10),
    );
    body = (
      <div className="scheme-node-points">
        {tags.length === 0 ? (
          <div className="scheme-node-point-row muted">Без изменений</div>
        ) : (
          tags.map((tag) => {
            const amount = Number.parseInt(String(influence[tag]), 10);
            const info = characterInfo(schema, tag);
            return (
              <div
                className="scheme-node-point-row"
                key={tag}
                style={{ color: info.color }}
              >
                {shortText(
                  `${info.name}${amount > 0 ? ` +${amount}` : ` ${amount}`}`,
                  30,
                )}
              </div>
            );
          })
        )}
      </div>
    );
  } else {
    body = (
      <div className="scheme-node-title" title={node.title}>
        {shortText(node.title, 64)}
      </div>
    );
  }

  return (
    <div
      className={[
        "scheme-node",
        `scheme-node--${type}`,
        node.hidden ? "is-hidden" : "",
        selected ? "is-selected" : "",
        dragging ? "is-dragging" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-node-id={node.id}
      data-node-type={type}
      aria-label={`Блок: ${node.title}`}
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
      }}
      onPointerDown={(event) => onPointerDown(event, node.id)}
    >
      <div className="scheme-node-type">{nodeTypeLabel(node)}</div>
      {node.hidden ? <div className="scheme-node-hidden-flag">СКРЫТ</div> : null}
      {body}
    </div>
  );
}
