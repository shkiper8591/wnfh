import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";

const OverviewPage = lazy(() => import("./pages/OverviewPage"));
const KnowledgePage = lazy(() => import("./pages/KnowledgePage"));
const BuilderPage = lazy(() => import("./pages/BuilderPage"));
const AuditPage = lazy(() => import("./pages/AuditPage"));
const EditorPage = lazy(() => import("./pages/EditorPage"));
const SchemasterPage = lazy(() => import("./pages/SchemasterPage"));

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="kb" element={<KnowledgePage />} />
        <Route path="builder" element={<BuilderPage />} />
        <Route path="builder/:entryId" element={<BuilderPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="editor" element={<EditorPage />} />
        <Route path="schemes" element={<SchemasterPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
