import { useDeferredValue, useMemo, useState } from "react";
import {
  Button,
  Card,
  Col,
  Empty,
  Input,
  Row,
  Select,
  Typography,
} from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { useHub } from "../app/HubContext";
import { EntryDrawer } from "../components/EntryDrawer";
import { InlineText } from "../components/InlineText";
import { PageHeader } from "../components/PageHeader";
import {
  buildSearchText,
  matchesTerms,
  splitTerms,
} from "../domain/search";
import type { KnowledgeEntry } from "../../shared/api";

export default function KnowledgePage() {
  const { data, categoryById } = useHub();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [selectedEntry, setSelectedEntry] = useState<KnowledgeEntry | null>(null);
  const deferredQuery = useDeferredValue(query);

  const indexed = useMemo(
    () =>
      (data?.knowledge.entries ?? []).map((entry) => ({
        entry,
        search: buildSearchText(
          entry,
          categoryById.get(entry.category)?.title ?? "",
        ),
      })),
    [data, categoryById],
  );
  const terms = useMemo(() => splitTerms(deferredQuery), [deferredQuery]);
  const categories = data?.knowledge.categories ?? [];

  const groups = useMemo(
    () =>
      categories
        .map((category) => ({
          category,
          entries: indexed
            .filter(
              ({ entry, search }) =>
                entry.category === category.id &&
                (categoryId === "all" || entry.category === categoryId) &&
                matchesTerms(search, terms),
            )
            .map(({ entry }) => entry),
        }))
        .filter((group) => group.entries.length > 0),
    [categories, indexed, terms, categoryId],
  );

  if (!data) return null;

  const total = groups.reduce((sum, group) => sum + group.entries.length, 0);
  const showEmpty = total === 0;
  const hasFilters = query.trim() !== "" || categoryId !== "all";

  function clearFilters(): void {
    setQuery("");
    setCategoryId("all");
  }

  return (
    <div className="page" data-testid="knowledge-page">
      <PageHeader
        title="База знаний"
        subtitle={`${data.stats.functions} функций · ${data.stats.articles} статей · сверено ${data.app.verified_at}`}
      />

      <div className="toolbar">
        <Input
          className="search"
          value={query}
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Поиск: функция, правило, ошибка…"
          aria-label="Поиск по базе знаний"
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select
          style={{ width: 210 }}
          value={categoryId}
          aria-label="Раздел базы знаний"
          options={[
            { value: "all", label: "Все разделы" },
            ...categories.map((category) => ({
              value: category.id,
              label: category.title,
            })),
          ]}
          onChange={(next: string) => setCategoryId(next)}
        />
        <Typography.Text type="secondary" className="toolbar-count">
          {hasFilters
            ? `Найдено: ${total} из ${data.knowledge.entries.length}`
            : `Материалов: ${data.knowledge.entries.length}`}
        </Typography.Text>
      </div>

      {showEmpty ? (
        <Empty description="Ничего не найдено">
          {hasFilters ? (
            <Button onClick={clearFilters}>Сбросить поиск</Button>
          ) : null}
        </Empty>
      ) : (
        groups.map((group) => (
          <section className="kb-group" key={group.category.id}>
            <div className="kb-group-head">
              <Typography.Title level={5}>
                {group.category.title}
              </Typography.Title>
              <span>{group.entries.length}</span>
            </div>
            <Row gutter={[12, 12]}>
              {group.entries.map((entry) => (
                <Col xs={24} md={12} xl={8} key={entry.id}>
                  <Card
                    size="small"
                    hoverable
                    className="entry-card"
                    role="button"
                    tabIndex={0}
                    aria-label={`Открыть: ${entry.title}`}
                    onClick={() => setSelectedEntry(entry)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedEntry(entry);
                      }
                    }}
                  >
                    <div className="entry-card-title">
                      {entry.type === "function" ? (
                        <code>{entry.title}</code>
                      ) : (
                        entry.title
                      )}
                    </div>
                    <div className="entry-card-summary">
                      <InlineText text={entry.summary} />
                    </div>
                  </Card>
                </Col>
              ))}
            </Row>
          </section>
        ))
      )}

      <EntryDrawer
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
}
