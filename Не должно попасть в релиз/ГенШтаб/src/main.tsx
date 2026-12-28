import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { App as AntdApp, ConfigProvider } from "antd";
import ruRU from "antd/locale/ru_RU";
import "antd/dist/reset.css";
import "./styles.css";
import { App } from "./App";
import { HubProvider } from "./app/HubContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { appTheme } from "./theme";

const container = document.getElementById("root");
if (!container) throw new Error("Корневой элемент #root не найден.");

createRoot(container).render(
  <StrictMode>
    <ConfigProvider locale={ruRU} theme={appTheme}>
      <AntdApp>
        <ErrorBoundary>
          <HashRouter>
            <HubProvider>
              <App />
            </HubProvider>
          </HashRouter>
        </ErrorBoundary>
      </AntdApp>
    </ConfigProvider>
  </StrictMode>,
);
