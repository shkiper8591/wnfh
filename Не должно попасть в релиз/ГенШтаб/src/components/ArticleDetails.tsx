import { Table, Typography, type TableColumnsType } from "antd";
import type {
  ArticleBlock,
  ArticleEntry,
} from "../../shared/api";
import { CodeBlock } from "./CodeBlock";
import { InlineText } from "./InlineText";

type TableBlock = Extract<ArticleBlock, { kind: "table" }>;
type Row = Record<string, string>;

function ArticleTable({ block }: { block: TableBlock }) {
  const columns: TableColumnsType<Row> = block.headers.map((header, index) => ({
    title: <InlineText text={header} />,
    dataIndex: `c${index}`,
    key: `c${index}`,
    render: (value: string) => <InlineText text={value} />,
  }));
  const dataSource: Row[] = block.rows.map((row, rowIndex) => ({
    key: String(rowIndex),
    ...Object.fromEntries(
      row.map((cell, columnIndex) => [`c${columnIndex}`, cell]),
    ),
  }));
  return (
    <Table<Row>
      className="article-table"
      columns={columns}
      dataSource={dataSource}
      pagination={false}
      size="small"
      scroll={{ x: "max-content" }}
    />
  );
}

function Block({ block }: { block: ArticleBlock }) {
  switch (block.kind) {
    case "p":
      return (
        <Typography.Paragraph>
          <InlineText text={block.text} />
        </Typography.Paragraph>
      );
    case "h":
      return (
        <Typography.Title level={5} className="details-title">
          <InlineText text={block.text} />
        </Typography.Title>
      );
    case "list":
      return (
        <ul className="article-list">
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineText text={item} />
            </li>
          ))}
        </ul>
      );
    case "code":
      return (
        <div className="example">
          {block.caption ? (
            <Typography.Text type="secondary" className="example-caption">
              <InlineText text={block.caption} />
            </Typography.Text>
          ) : null}
          <CodeBlock code={block.code} />
        </div>
      );
    case "callout":
      return (
        <div className={`callout callout--${block.tone}`}>
          {block.title ? <div className="callout-title">{block.title}</div> : null}
          <InlineText text={block.text} />
        </div>
      );
    case "table":
      return <ArticleTable block={block} />;
  }
}

export function ArticleDetails({ entry }: { entry: ArticleEntry }) {
  return (
    <div className="details">
      <Typography.Paragraph type="secondary" className="article-lead">
        <InlineText text={entry.summary} />
      </Typography.Paragraph>
      {entry.blocks.map((block, index) => (
        <Block block={block} key={index} />
      ))}
    </div>
  );
}
