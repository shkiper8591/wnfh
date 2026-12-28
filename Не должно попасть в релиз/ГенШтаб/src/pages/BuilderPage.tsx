import { useMemo } from "react";
import { Button, Empty, Result, Select } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { useHub } from "../app/HubContext";
import { PageHeader } from "../components/PageHeader";
import { BuilderForm } from "../components/builder/BuilderForm";
import { InlineText } from "../components/InlineText";

export default function BuilderPage() {
  const { functions, catalog, categoryById } = useHub();
  const { entryId } = useParams();
  const navigate = useNavigate();

  const selected = useMemo(
    () => functions.find((item) => item.id === entryId) ?? null,
    [functions, entryId],
  );
  const fallback = useMemo(
    () =>
      functions.find((item) => item.id === "wnfh_set_time") ??
      functions[0] ??
      null,
    [functions],
  );

  if (entryId && !selected) {
    return (
      <div className="page" data-testid="builder-page">
        <PageHeader title="Конструктор" />
        <Result
          status="404"
          title="Функция не найдена"
          subTitle="Проверьте адрес или выберите функцию из списка."
          extra={
            <Button
              type="primary"
              onClick={() => navigate("/builder", { replace: true })}
            >
              К конструктору
            </Button>
          }
        />
      </div>
    );
  }

  const entry = selected ?? fallback;
  const options = functions.map((item) => ({
    value: item.id,
    label: `${item.title} — ${categoryById.get(item.category)?.title ?? item.category}`,
  }));

  return (
    <div className="page" data-testid="builder-page">
      <PageHeader
        title="Конструктор"
        subtitle="Готовый вызов по сигнатуре функции."
      />
      {entry ? (
        <>
          <Select
            className="builder-select"
            value={entry.id}
            options={options}
            showSearch
            optionFilterProp="label"
            aria-label="Функция"
            placeholder="Выберите функцию"
            onChange={(next: string) =>
              navigate(`/builder/${encodeURIComponent(next)}`)
            }
          />
          <div className="builder-meta">
            <code>{entry.signature}</code>
            <span>
              <InlineText text={entry.summary} />
            </span>
          </div>
          <BuilderForm
            key={entry.id}
            entry={entry}
            catalog={catalog}
            functions={functions}
          />
        </>
      ) : (
        <Empty description="В базе знаний нет функций." />
      )}
    </div>
  );
}
