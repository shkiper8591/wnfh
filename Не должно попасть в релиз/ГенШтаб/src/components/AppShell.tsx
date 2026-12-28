import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import {
  ApartmentOutlined,
  BookOutlined,
  CheckCircleOutlined,
  CodeOutlined,
  EditOutlined,
  HomeOutlined,
} from "@ant-design/icons";
import {
  Button,
  Layout,
  Menu,
  Modal,
  Result,
  Spin,
  type MenuProps,
} from "antd";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useHub } from "../app/HubContext";
import {
  getEditorDirty,
  saveAllOpenScenarios,
  subscribeEditorGuard,
} from "../app/editorGuard";

const { Sider, Content } = Layout;

const TITLES: Record<string, string> = {
  "/": "Обзор",
  "/kb": "База знаний",
  "/builder": "Конструктор",
  "/audit": "Проверка сценария",
  "/editor": "Редактор сценариев",
  "/schemes": "СхемМастер",
};

const NAV_ITEMS: MenuProps["items"] = [
  { key: "/", icon: <HomeOutlined />, label: "Обзор" },
  { key: "/editor", icon: <EditOutlined />, label: "Редактор" },
  { key: "/kb", icon: <BookOutlined />, label: "База знаний" },
  { key: "/builder", icon: <CodeOutlined />, label: "Конструктор" },
  { key: "/audit", icon: <CheckCircleOutlined />, label: "Проверка" },
  { key: "/schemes", icon: <ApartmentOutlined />, label: "СхемМастер" },
];

export function AppShell() {
  const { data, loading, error, reload } = useHub();
  const location = useLocation();
  const navigate = useNavigate();
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(
    null,
  );
  const [savingBeforeNavigation, setSavingBeforeNavigation] = useState(false);
  const editorDirty = useSyncExternalStore(
    subscribeEditorGuard,
    getEditorDirty,
    getEditorDirty,
  );

  const section =
    location.pathname === "/"
      ? "/"
      : `/${location.pathname.split("/")[1] ?? ""}`;
  const pageTitle = TITLES[section] ?? "ГенШтаб";

  useEffect(() => {
    document.title = `${pageTitle} · ГенШтаб`;
  }, [pageTitle]);

  useEffect(() => {
    const dispose = window.hub.onEditorSaveAllRequest(() => {
      void saveAllOpenScenarios().then((ok) => {
        void window.hub.editorCompleteClose(ok).catch(() => undefined);
      });
    });
    return dispose;
  }, []);

  if (!data) {
    if (error && !loading) {
      return (
        <div className="boot-screen">
          <Result
            status="error"
            title="Не удалось загрузить ГенШтаб"
            subTitle={error}
            extra={
              <Button
                type="primary"
                onClick={() => void reload().catch(() => undefined)}
              >
                Повторить
              </Button>
            }
          />
        </div>
      );
    }
    return (
      <div className="boot-screen">
        <div className="boot-loading">
          <div className="brand-mark" aria-hidden="true">
            Г
          </div>
          <Spin />
          <span>Загрузка данных…</span>
        </div>
      </div>
    );
  }

  const flush = section === "/schemes" || section === "/editor";

  const handleMenuClick: MenuProps["onClick"] = ({ key }) => {
    if (section === "/editor" && editorDirty && key !== "/editor") {
      setPendingNavigation(key);
      return;
    }
    navigate(key);
  };

  const leaveWithoutSaving = () => {
    if (!pendingNavigation) return;
    const target = pendingNavigation;
    setPendingNavigation(null);
    navigate(target);
  };

  const leaveAfterSaving = async () => {
    if (!pendingNavigation) return;
    const target = pendingNavigation;
    setSavingBeforeNavigation(true);
    const ok = await saveAllOpenScenarios();
    setSavingBeforeNavigation(false);
    setPendingNavigation(null);
    if (ok) navigate(target);
  };

  return (
    <Layout className="app-shell">
      <Sider
        className="app-sider"
        width={216}
        collapsedWidth={64}
        breakpoint="xl"
        trigger={null}
        theme="dark"
      >
        <div className="brand" title="ГенШтаб">
          <div className="brand-mark" aria-hidden="true">
            Г
          </div>
          <div className="brand-copy">
            <div className="brand-title">ГенШтаб</div>
            <div className="brand-subtitle">Мы не отсюда</div>
          </div>
        </div>
        <Menu
          className="app-menu"
          mode="inline"
          theme="dark"
          items={NAV_ITEMS}
          selectedKeys={[TITLES[section] ? section : "/"]}
          onClick={handleMenuClick}
        />
        <div className="sider-footer" title="Локальное приложение">
          v{data.app.version} · локально
        </div>
      </Sider>
      <Layout className="app-main">
        <Content
          className={flush ? "app-content app-content--flush" : "app-content"}
        >
          <Suspense
            fallback={
              <div className="loading-state">
                <Spin />
                <span>Загрузка раздела…</span>
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </Content>
      </Layout>
      <Modal
        open={pendingNavigation !== null}
        title="Несохранённые изменения"
        onCancel={() => {
          if (!savingBeforeNavigation) setPendingNavigation(null);
        }}
        mask={{ closable: !savingBeforeNavigation }}
        closable={!savingBeforeNavigation}
        footer={[
          <Button
            key="cancel"
            disabled={savingBeforeNavigation}
            onClick={() => setPendingNavigation(null)}
          >
            Отмена
          </Button>,
          <Button
            key="discard"
            danger
            disabled={savingBeforeNavigation}
            onClick={leaveWithoutSaving}
          >
            Не сохранять
          </Button>,
          <Button
            key="save"
            type="primary"
            loading={savingBeforeNavigation}
            onClick={() => void leaveAfterSaving()}
          >
            Сохранить и перейти
          </Button>,
        ]}
      >
        <p>
          В редакторе есть несохранённые сценарии. Сохранить их перед
          переходом в другой раздел?
        </p>
      </Modal>
    </Layout>
  );
}
