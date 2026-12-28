import { useEffect, useState } from "react";
import {
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Row,
  Statistic,
  Tag,
  Typography,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useHub } from "../app/HubContext";
import { PageHeader } from "../components/PageHeader";
import { schemeHealth } from "../domain/scheme";

function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return year && month && day ? `${day}.${month}.${year}` : isoDate;
}

export default function OverviewPage() {
  const { data, reload, refreshStatus } = useHub();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  if (!data) return null;

  async function refresh(): Promise<void> {
    setRefreshing(true);
    try {
      await reload();
      await refreshStatus();
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Не удалось обновить данные");
    } finally {
      setRefreshing(false);
    }
  }

  const health = schemeHealth(data.schemaster);
  const summary = data.audit_summary;
  const metrics = [
    { title: "Функции", value: data.stats.functions },
    { title: "Статьи", value: data.stats.articles },
    { title: "Узлы схемы", value: data.stats.scheme_nodes },
    { title: "Связи схемы", value: data.stats.scheme_edges },
  ];

  return (
    <div className="page" data-testid="overview-page">
      <PageHeader
        title="Обзор"
        subtitle={`Мастерская мода «Мы не отсюда» · знания сверены ${formatDate(data.app.verified_at)}`}
        actions={
          <Button
            icon={<ReloadOutlined />}
            loading={refreshing}
            onClick={() => void refresh()}
          >
            Обновить
          </Button>
        }
      />

      <Row gutter={[12, 12]}>
        {metrics.map((metric) => (
          <Col xs={12} lg={6} key={metric.title}>
            <Card size="small" className="stat-card">
              <Statistic title={metric.title} value={metric.value} />
            </Card>
          </Col>
        ))}
      </Row>

      <Row gutter={[12, 12]} className="section-row">
        <Col xs={24} xl={12}>
          <Card
            size="small"
            title="Схема мода"
            extra={
              <Button
                type="link"
                size="small"
                onClick={() => navigate("/schemes")}
              >
                Открыть СхемМастер
              </Button>
            }
          >
            <div className="status-head">
              <Tag color={health.tone}>{health.label}</Tag>
              <span className="status-hint">{health.hint}</span>
            </div>
            <Descriptions
              size="small"
              column={3}
              colon={false}
              items={[
                { key: "days", label: "Дней", children: data.schemaster.days_count },
                { key: "nodes", label: "Узлов", children: data.schemaster.nodes },
                { key: "edges", label: "Связей", children: data.schemaster.edges },
              ]}
            />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card
            size="small"
            title="Проверка сценариев"
            extra={
              <Button
                type="link"
                size="small"
                onClick={() => navigate("/audit")}
              >
                Открыть проверку
              </Button>
            }
          >
            <div className="status-head">
              <Tag color={summary.total > 0 ? "warning" : "success"}>
                {summary.total > 0 ? "Есть замечания" : "Замечаний нет"}
              </Tag>
              <span className="status-hint">
                Чтение scripts/days, без изменения файлов.
              </span>
            </div>
            <div className="counts">
              <span className="count-error">
                Ошибки: <b>{summary.by_severity.error}</b>
              </span>
              <span className="count-warning">
                Предупреждения: <b>{summary.by_severity.warning}</b>
              </span>
              <span>
                Информация: <b>{summary.by_severity.info ?? 0}</b>
              </span>
            </div>
            <Typography.Text type="secondary" className="status-hint">
              Подробности и подсказки — на странице проверки.
            </Typography.Text>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
