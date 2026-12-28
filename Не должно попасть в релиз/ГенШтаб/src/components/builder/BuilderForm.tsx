import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Form,
  Input,
  List,
  Row,
  Segmented,
  Tabs,
  Typography,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import type { Catalog, FunctionEntry } from "../../../shared/api";
import {
  analyzeSnippet,
  type AnalysisIssue,
} from "../../domain/analyzer";
import {
  buildCall,
  initialValues,
  type BuilderValues,
  type CallFormat,
  type FieldValue,
} from "../../domain/builder";
import { characterOptions } from "../../domain/catalog";
import { CodeBlock } from "../CodeBlock";
import { SeverityTag } from "../SeverityTag";
import { ParamField } from "./ParamField";

interface BuilderFormProps {
  entry: FunctionEntry;
  catalog: Catalog;
  functions: FunctionEntry[];
}

export function BuilderForm({ entry, catalog, functions }: BuilderFormProps) {
  const defaultFormat: CallFormat =
    entry.format === "expression" ? "expression" : "statement";
  const [values, setValues] = useState<BuilderValues>(() =>
    initialValues(entry),
  );
  const [showAll, setShowAll] = useState(false);
  const [format, setFormat] = useState<CallFormat>(defaultFormat);
  const [snippet, setSnippet] = useState("");
  const [issues, setIssues] = useState<AnalysisIssue[] | null>(null);

  const characters = useMemo(() => characterOptions(catalog), [catalog]);
  const analysisCatalog = useMemo(
    () => ({
      ...catalog,
      documented: functions.map((item) => ({
        call_name: item.call_name,
        kind: item.kind,
      })),
    }),
    [catalog, functions],
  );
  const result = useMemo(
    () => buildCall(entry, values, { showAll, format }),
    [entry, values, showAll, format],
  );
  const fieldErrors = result.ok ? {} : result.errors;
  const hasOptional = entry.params.some((param) => !param.required);
  const isExpression = entry.format === "expression";

  function setField(name: string, value: FieldValue): void {
    setValues((previous) => ({ ...previous, [name]: value }));
  }

  function reset(): void {
    setValues(initialValues(entry));
    setShowAll(false);
    setFormat(defaultFormat);
  }

  function checkSnippet(): void {
    setIssues(analyzeSnippet(snippet, analysisCatalog));
  }

  const codeTab = (
    <div className="code-pane">
      {hasOptional || isExpression ? (
        <div className="builder-options">
          {hasOptional ? (
            <Checkbox
              checked={showAll}
              onChange={(event) => setShowAll(event.target.checked)}
            >
              Все параметры
            </Checkbox>
          ) : (
            <span />
          )}
          {isExpression ? (
            <Segmented
              size="small"
              value={format}
              options={[
                { label: "Выражение", value: "expression" },
                { label: "Команда ($)", value: "statement" },
              ]}
              onChange={(next) => setFormat(next as CallFormat)}
            />
          ) : null}
        </div>
      ) : null}
      {result.ok ? (
        <CodeBlock code={result.code} testId="builder-code" />
      ) : (
        <Alert type="error" showIcon title={result.error} />
      )}
    </div>
  );

  const checkTab = (
    <div className="check-snippet">
      <Typography.Text type="secondary">
        Вставьте фрагмент сценария. Проверяются характерные ошибки вызовов, без
        замены Ren&apos;Py lint.
      </Typography.Text>
      <Input.TextArea
        className="mono-input"
        value={snippet}
        autoSize={{ minRows: 7, maxRows: 16 }}
        placeholder={'$ wnfh_set_time("sunset")'}
        aria-label="Фрагмент сценария"
        onChange={(event) => {
          setSnippet(event.target.value);
          setIssues(null);
        }}
      />
      <div className="check-actions">
        <Button
          type="primary"
          disabled={!snippet.trim()}
          onClick={checkSnippet}
        >
          Проверить
        </Button>
        {issues?.length ? (
          <Typography.Text type="secondary">
            Найдено: {issues.length}
          </Typography.Text>
        ) : null}
      </div>
      {issues && issues.length === 0 ? (
        <Typography.Text type="success">Замечаний нет.</Typography.Text>
      ) : null}
      {issues && issues.length > 0 ? (
        <List<AnalysisIssue>
          size="small"
          split={false}
          dataSource={issues}
          renderItem={(issue) => (
            <List.Item className="issue-row">
              <div>
                <div className="issue-head">
                  <SeverityTag severity={issue.severity} />
                  <Typography.Text type="secondary">
                    строка {issue.line}
                  </Typography.Text>
                </div>
                <div className="issue-message">{issue.message}</div>
                <div className="issue-hint">{issue.hint}</div>
                {issue.excerpt ? (
                  <code className="issue-excerpt">{issue.excerpt}</code>
                ) : null}
              </div>
            </List.Item>
          )}
        />
      ) : null}
    </div>
  );

  return (
    <Row gutter={[16, 16]} align="top">
      <Col xs={24} xl={14}>
        <Card
          size="small"
          title="Параметры"
          extra={
            <Button
              type="text"
              size="small"
              icon={<ReloadOutlined />}
              onClick={reset}
            >
              Сбросить
            </Button>
          }
        >
          {entry.params.length > 0 ? (
            <Form layout="vertical" component="div" className="builder-form">
              {entry.params.map((param) => (
                <ParamField
                  key={param.name}
                  param={param}
                  value={values[param.name]}
                  error={fieldErrors[param.name]}
                  characters={characters}
                  onChange={(value) => setField(param.name, value)}
                />
              ))}
            </Form>
          ) : (
            <Typography.Text type="secondary">
              У этой функции нет параметров.
            </Typography.Text>
          )}
        </Card>
      </Col>
      <Col xs={24} xl={10}>
        <Card size="small">
          <Tabs
            size="small"
            items={[
              { key: "code", label: "Код", children: codeTab },
              { key: "check", label: "Проверка", children: checkTab },
            ]}
          />
        </Card>
      </Col>
    </Row>
  );
}
