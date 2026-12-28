import { useEffect, useMemo, useState } from "react";
import { Alert, Modal, Select } from "antd";
import type { SchemeDocument } from "../../../shared/api";
import { dayTitle, shortText } from "../../domain/schemaster";

interface AddEdgeModalProps {
  open: boolean;
  day: number;
  schema: SchemeDocument;
  busy: boolean;
  onCancel(): void;
  onAdd(from: string, to: string, option: string | null): string;
}

export function AddEdgeModal({
  open,
  day,
  schema,
  busy,
  onCancel,
  onAdd,
}: AddEdgeModalProps) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [option, setOption] = useState("");
  const [error, setError] = useState("");
  const visibleNodes = useMemo(
    () =>
      Object.values(schema.nodes)
        .filter((node) => Number(node.day) === Number(day) && !node.hidden)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [day, schema.nodes],
  );

  useEffect(() => {
    if (!open) return;
    const first = visibleNodes[0]?.id ?? "";
    const second =
      visibleNodes.find((node) => node.id !== first)?.id ?? "";
    setFrom(first);
    setTo(second);
    setOption("");
    setError("");
  }, [open, day]);

  const source = schema.nodes[from];
  const targets = visibleNodes.filter((node) => node.id !== from);
  const optionValues =
    source?.type === "choice"
      ? [
          { value: "", label: "— без привязки к варианту —" },
          ...(source.options ?? []).map((item) => ({
            value: String(item.key),
            label: `${item.key} — ${shortText(item.title, 38)}`,
          })),
        ]
      : [{ value: "", label: "— не используется —" }];

  const handleFromChange = (value: string) => {
    setFrom(value);
    setError("");
    if (value === to) {
      setTo(visibleNodes.find((node) => node.id !== value)?.id ?? "");
    }
    setOption("");
  };

  const apply = () => {
    if (busy) return;
    const sourceNode = schema.nodes[from];
    const chosen =
      sourceNode?.type === "choice" && option !== "" ? option : null;
    const message = onAdd(from, to, chosen);
    if (message) {
      setError(message);
      return;
    }
    setError("");
    onCancel();
  };

  return (
    <Modal
      open={open}
      title={`Новая связь · ${dayTitle(day)}`}
      okText="Добавить связь"
      cancelText="Отмена"
      confirmLoading={busy}
      onOk={apply}
      onCancel={onCancel}
      width={440}
      centered
    >
      <div className="scheme-edge-form">
        <label className="scheme-field">
          <span>Откуда</span>
          <Select
            value={from || undefined}
            showSearch
            optionFilterProp="label"
            options={visibleNodes.map((node) => ({
              value: node.id,
              label: shortText(node.title || node.id, 58),
            }))}
            onChange={handleFromChange}
          />
        </label>
        <label className="scheme-field">
          <span>Куда</span>
          <Select
            value={to || undefined}
            showSearch
            optionFilterProp="label"
            options={targets.map((node) => ({
              value: node.id,
              label: shortText(node.title || node.id, 58),
            }))}
            onChange={(value) => {
              setTo(value);
              setError("");
            }}
          />
        </label>
        <label className="scheme-field">
          <span>Вариант выбора</span>
          <Select
            value={source?.type === "choice" ? option : ""}
            disabled={source?.type !== "choice"}
            options={optionValues}
            onChange={setOption}
          />
        </label>
        <div className="scheme-mini-note">
          {source?.type === "choice"
            ? "Стрелка выйдет из строки выбранного варианта. «Без привязки» — из середины блока вариантов."
            : "Для флагов и изменений отношений вариант не используется."}
        </div>
        {error ? <Alert type="error" showIcon message={error} /> : null}
      </div>
    </Modal>
  );
}
