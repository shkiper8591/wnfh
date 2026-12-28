import { Alert, Badge, List, Tag, Typography } from "antd";
import type {
  SchemeDocument,
  SchemeIssue,
  SchemasterStatus,
} from "../../../shared/api";
import {
  daysWithNodes,
  sortedIssues,
} from "../../domain/schemaster";

interface StatusProps {
  schema: SchemeDocument;
  status: SchemasterStatus;
  dirty: boolean;
  sourceStale: boolean;
  bakedCurrent: boolean;
}

export function SchemeStatusPanel({
  schema,
  status,
  dirty,
  sourceStale,
  bakedCurrent,
}: StatusProps) {
  const rows: Array<{
    tone: "success" | "warning" | "error";
    title: string;
    detail: string;
    path?: string;
  }> = [];
  if (dirty) {
    rows.push({
      tone: "warning",
      title: "Рабочий проект",
      detail: "Есть несохранённые изменения в редакторе.",
    });
  } else {
    rows.push({
      tone: "success",
      title: "Рабочий проект",
      detail: "Изменения сохранены в файл проекта.",
      path: status.project_path,
    });
  }
  if (sourceStale) {
    rows.push({
      tone: "warning",
      title: "Сценарий",
      detail:
        status.fingerprint_error ||
        "Сценарий изменился после последней сборки. Нажмите «Обновить из сценария».",
    });
  } else {
    rows.push({
      tone: "success",
      title: "Сценарий",
      detail: "Файлы .rpy совпадают с сохранённой схемой.",
    });
  }
  if (!status.baked_exists) {
    rows.push({
      tone: "warning",
      title: "Запечённая схема",
      detail: "В моде ещё нет файла схемы. Нажмите «Запечь в мод».",
      path: status.baked_path,
    });
  } else if (bakedCurrent) {
    rows.push({
      tone: "success",
      title: "Запечённая схема",
      detail: "Файл в моде соответствует текущему проекту.",
      path: status.baked_path,
    });
  } else if (status.baked?.error) {
    rows.push({
      tone: "error",
      title: "Запечённая схема",
      detail: `Файл в моде повреждён: ${status.baked.error}`,
      path: status.baked_path,
    });
  } else {
    rows.push({
      tone: "warning",
      title: "Запечённая схема",
      detail:
        "В моде лежит другая версия. Запеките схему после правок или пересборки.",
      path: status.baked_path,
    });
  }
  if (status.source_fingerprint) {
    rows.push({
      tone: "success",
      title: "Отпечаток исходников",
      detail: `${status.source_fingerprint.slice(0, 16)}…`,
    });
  }

  return (
    <div className="scheme-status-list">
      {rows.map((row) => (
        <div className="scheme-status-row" key={row.title}>
          <Badge status={row.tone} />
          <div>
            <b>{row.title}</b>
            <div className="scheme-status-detail">{row.detail}</div>
            {row.path ? (
              <code className="scheme-path">{row.path}</code>
            ) : null}
          </div>
        </div>
      ))}
      {schema.source?.files?.length ? (
        <Typography.Text type="secondary" className="scheme-source-files">
          Исходников в отпечатке: {schema.source.files.length}
        </Typography.Text>
      ) : null}
    </div>
  );
}

export function SchemeValidationPanel({
  issues,
}: {
  issues: SchemeIssue[] | undefined;
}) {
  const items = sortedIssues(issues);
  if (items.length === 0) {
    return (
      <Alert
        type="success"
        showIcon
        message="Ошибок и предупреждений нет"
        description="Схему можно запекать."
      />
    );
  }
  const errors = items.filter((issue) => issue.level === "error").length;
  const warnings = items.length - errors;
  return (
    <div className="scheme-validation">
      <div className="scheme-validation-counts">
        {errors > 0 ? <Tag color="error">Ошибки: {errors}</Tag> : null}
        {warnings > 0 ? <Tag color="warning">Предупреждения: {warnings}</Tag> : null}
      </div>
      <List
        size="small"
        split={false}
        dataSource={items.slice(0, 40)}
        renderItem={(issue, index) => (
          <List.Item className="scheme-issue-row" key={`${issue.message}:${index}`}>
            <div className="scheme-issue">
              <Tag color={issue.level === "error" ? "error" : "warning"}>
                {issue.level === "error" ? "Ошибка" : "Замечание"}
              </Tag>
              {issue.day !== undefined ? (
                <span className="scheme-issue-day">День {issue.day}</span>
              ) : null}
              <div className="scheme-issue-message">{issue.message}</div>
            </div>
          </List.Item>
        )}
      />
      {items.length > 40 ? (
        <Typography.Text type="secondary">
          …и ещё {items.length - 40}
        </Typography.Text>
      ) : null}
    </div>
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  try {
    return date.toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(value);
  }
}

export function SchemeReportPanel({ schema }: { schema: SchemeDocument }) {
  const report = schema.report ?? {};
  const nodes = Object.keys(schema.nodes).length;
  const edges = Object.keys(schema.edges).length;
  const days = daysWithNodes(schema).length;
  const orphans = report.orphan_overrides ?? [];
  return (
    <div className="scheme-report">
      <div className="scheme-report-stats">
        <span>
          Узлов: <b>{nodes}</b>
        </span>
        <span>
          Стрелок: <b>{edges}</b>
        </span>
        <span>
          Дней: <b>{days}</b>
        </span>
      </div>
      {schema.source?.fingerprint ? (
        <div className="scheme-report-row">
          <b>Отпечаток:</b>{" "}
          <code>{schema.source.fingerprint.slice(0, 24)}…</code>
        </div>
      ) : null}
      {schema.generated_at ? (
        <div className="scheme-report-row">
          <b>Собрано:</b> {formatDate(schema.generated_at)}
        </div>
      ) : null}
      {(report.added_nodes ?? []).length ? (
        <div className="scheme-report-row">
          <b>Новых узлов:</b> {report.added_nodes?.length}
        </div>
      ) : null}
      {(report.removed_nodes ?? []).length ? (
        <div className="scheme-report-row">
          <b>Исчезло узлов:</b> {report.removed_nodes?.length}
        </div>
      ) : null}
      {(report.added_edges ?? []).length ? (
        <div className="scheme-report-row">
          <b>Новых стрелок:</b> {report.added_edges?.length}
        </div>
      ) : null}
      {(report.removed_edges ?? []).length ? (
        <div className="scheme-report-row">
          <b>Исчезло стрелок:</b> {report.removed_edges?.length}
        </div>
      ) : null}
      {orphans.length ? (
        <Alert
          type="warning"
          showIcon
          message="Неприменённые ручные правки"
          description={
            <div>
              {orphans.slice(0, 6).map((item) => (
                <div key={item}>{item}</div>
              ))}
              {orphans.length > 6 ? <div>…и ещё {orphans.length - 6}</div> : null}
            </div>
          }
        />
      ) : null}
      <div className="scheme-mini-note">
        Проект хранит ручные правки. Запекание записывает готовую схему с
        координатами и линиями в мод, чтобы игра не разбирала сценарий заново.
      </div>
    </div>
  );
}
