import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  Result,
  Row,
  Segmented,
  Spin,
  Statistic,
  Table,
  Typography,
  type TableColumnsType,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import type { AuditIssue, AuditReport, Severity } from "../../shared/api";
import { useHub } from "../app/HubContext";
import { PageHeader } from "../components/PageHeader";
import { SeverityTag } from "../components/SeverityTag";
import { hubApi } from "../api/hub";

type AuditFilter = Severity | "all";
type AuditRow = AuditIssue & { rowKey: string };

const columns: TableColumnsType<AuditRow> = [
  {
    title: "Уровень",
    key: "severity",
    width: 150,
    render: (_, issue) => <SeverityTag severity={issue.severity} />,
  },
  {
    title: "Место",
    key: "place",
    width: 310,
    render: (_, issue) => (
      <Link
        className="issue-place issue-open-link"
        to={`/editor?file=${encodeURIComponent(issue.file)}&line=${issue.line}`}
        title="Открыть эту строку в редакторе"
      >
        <code>{issue.file}</code>
        <span>строка {issue.line}</span>
      </Link>
    ),
  },
  {
    title: "Замечание",
    key: "message",
    render: (_, issue) => (
      <div>
        <div className="issue-message">{issue.message}</div>
        <div className="issue-hint">{issue.hint}</div>
        {issue.excerpt ? (
          <code className="issue-excerpt">{issue.excerpt}</code>
        ) : null}
      </div>
    ),
  },
];

export default function AuditPage() {
  const { data } = useHub();
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AuditFilter>("all");
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    hubApi
      .audit()
      .then((report) => {
        if (!cancelled) setAudit(report);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [generation]);

  const issues = useMemo<AuditRow[]>(
    () =>
      (audit?.issues ?? []).map((issue, index) => ({
        ...issue,
        rowKey: `${issue.file}:${issue.line}:${issue.code}:${index}`,
      })),
    [audit],
  );
  const filtered = useMemo(
    () =>
      filter === "all"
        ? issues
        : issues.filter((issue) => issue.severity === filter),
    [issues, filter],
  );

  if (!data) return null;
  const summary = audit?.summary ?? data.audit_summary;

  const filterOptions: Array<{ label: string; value: AuditFilter }> = [
    { label: `Все (${summary.total})`, value: "all" },
    { label: `Ошибки (${summary.by_severity.error})`, value: "error" },
    {
      label: `Предупреждения (${summary.by_severity.warning})`,
      value: "warning",
    },
  ];
  if (summary.by_severity.info > 0) {
    filterOptions.push({
      label: `Информация (${summary.by_severity.info})`,
      value: "info",
    });
  }

  const usage = Object.entries(audit?.usage ?? {});

  return (
    <div className="page" data-testid="audit-page">
      <PageHeader
        title="Проверка сценария"
        subtitle="Эвристика по scripts/days. Файлы не изменяются."
        actions={
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => setGeneration((value) => value + 1)}
          >
            Обновить
          </Button>
        }
      />

      {!audit && loading ? (
        <div className="loading-state">
          <Spin />
          <span>Проверяем сценарии…</span>
        </div>
      ) : null}

      {!audit && error && !loading ? (
        <Result
          status="warning"
          title="Проверка не загрузилась"
          subTitle={error}
          extra={
            <Button
              type="primary"
              onClick={() => setGeneration((value) => value + 1)}
            >
              Повторить
            </Button>
          }
        />
      ) : null}

      {audit ? (
        <>
          {error ? (
            <Alert
              className="audit-alert"
              type="error"
              showIcon
              title="Не удалось обновить проверку"
              description={error}
            />
          ) : null}

          <Row gutter={[12, 12]} className="audit-summary">
            {(
              [
                ["error", "Ошибки"],
                ["warning", "Предупреждения"],
                ["info", "Информация"],
              ] as Array<[Severity, string]>
            ).map(([severity, title]) => (
              <Col xs={24} sm={8} key={severity}>
                <Card
                  size="small"
                  className={`stat-card audit-stat audit-${severity}`}
                >
                  <Statistic
                    title={title}
                    value={audit.summary.by_severity[severity]}
                  />
                </Card>
              </Col>
            ))}
          </Row>

          <Typography.Text type="secondary" className="audit-meta">
            Проверено файлов: {audit.scanned_files}; строк:{" "}
            {audit.scanned_lines.toLocaleString("ru-RU")}.
          </Typography.Text>

          <div data-testid="audit-issues">
            <Card
              size="small"
              title="Замечания"
              extra={
                <Segmented
                  size="small"
                  value={filter}
                  options={filterOptions}
                  onChange={(value) => setFilter(value as AuditFilter)}
                />
              }
            >
              <Table<AuditRow>
                rowKey="rowKey"
                columns={columns}
                dataSource={filtered}
                pagination={false}
                size="small"
                scroll={{ x: 900 }}
              />
            </Card>
          </div>

          {usage.length > 0 ? (
            <Collapse
              className="usage-collapse"
              size="small"
              items={[
                {
                  key: "usage",
                  label: `Использование функций (${usage.length})`,
                  children: (
                    <div className="usage-list">
                      {usage.map(([name, count]) => (
                        <div className="usage-item" key={name}>
                          <code>{name}</code>
                          <span>{count}</span>
                        </div>
                      ))}
                    </div>
                  ),
                },
              ]}
            />
          ) : null}

          <Typography.Paragraph type="secondary" className="disclaimer">
            {audit.disclaimer}
          </Typography.Paragraph>
        </>
      ) : null}
    </div>
  );
}
