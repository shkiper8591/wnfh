import { Tag } from "antd";
import type { Severity } from "../../shared/api";

const META: Record<
  Severity,
  { label: string; color: "error" | "warning" | "processing" }
> = {
  error: { label: "Ошибка", color: "error" },
  warning: { label: "Предупреждение", color: "warning" },
  info: { label: "Информация", color: "processing" },
};

export function SeverityTag({ severity }: { severity: Severity }) {
  const meta = META[severity] ?? META.info;
  return <Tag color={meta.color}>{meta.label}</Tag>;
}
