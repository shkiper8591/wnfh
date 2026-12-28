import { Table, Typography, type TableColumnsType } from "antd";
import type { FunctionEntry, ParamDef } from "../../shared/api";
import { CodeBlock } from "./CodeBlock";
import { InlineText } from "./InlineText";

const columns: TableColumnsType<ParamDef> = [
  {
    title: "Параметр",
    key: "name",
    render: (_, param) => (
      <div>
        <div className="param-name">
          <code>{param.name}</code>
          {param.required ? (
            <span className="param-required">обяз.</span>
          ) : null}
        </div>
        <Typography.Text type="secondary" className="param-desc">
          <InlineText text={param.description} />
        </Typography.Text>
      </div>
    ),
  },
  {
    title: "Тип",
    dataIndex: "type_label",
    key: "type",
    width: 150,
  },
  {
    title: "По умолчанию",
    key: "default",
    width: 120,
    render: (_, param) =>
      param.required
        ? "—"
        : (param.default_label ??
          (param.default === null || param.default === undefined
            ? "—"
            : String(param.default))),
  },
];

export function FunctionDetails({ entry }: { entry: FunctionEntry }) {
  return (
    <div className="details">
      <CodeBlock code={entry.signature} testId="details-signature" />
      <Typography.Paragraph className="details-description">
        <InlineText text={entry.description} />
      </Typography.Paragraph>

      {entry.params.length > 0 ? (
        <>
          <Typography.Title level={5} className="details-title">
            Параметры
          </Typography.Title>
          <Table<ParamDef>
            rowKey="name"
            columns={columns}
            dataSource={entry.params}
            pagination={false}
            size="small"
            scroll={{ x: 620 }}
          />
        </>
      ) : null}

      {entry.returns ? (
        <p className="details-return">
          <strong>Возвращает: </strong>
          <InlineText text={entry.returns} />
        </p>
      ) : null}

      {entry.examples.length > 0 ? (
        <>
          <Typography.Title level={5} className="details-title">
            Примеры
          </Typography.Title>
          {entry.examples.map((example, index) => (
            <div className="example" key={index}>
              {example.caption ? (
                <Typography.Text type="secondary" className="example-caption">
                  <InlineText text={example.caption} />
                </Typography.Text>
              ) : null}
              <CodeBlock code={example.code} />
            </div>
          ))}
        </>
      ) : null}

      {entry.notes.length > 0 ? (
        <>
          <Typography.Title level={5} className="details-title">
            Важно
          </Typography.Title>
          <ul className="notes">
            {entry.notes.map((note, index) => (
              <li key={index}>
                <InlineText text={note} />
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Typography.Text type="secondary" className="source-line">
        Исходник:{" "}
        <code>
          {entry.source.path}:{entry.source.line}
        </code>
      </Typography.Text>
    </div>
  );
}
