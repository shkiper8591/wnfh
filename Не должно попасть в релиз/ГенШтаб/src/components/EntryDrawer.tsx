import { Button, Drawer } from "antd";
import { useNavigate } from "react-router-dom";
import type { KnowledgeEntry } from "../../shared/api";
import { ArticleDetails } from "./ArticleDetails";
import { FunctionDetails } from "./FunctionDetails";

interface EntryDrawerProps {
  entry: KnowledgeEntry | null;
  onClose: () => void;
}

export function EntryDrawer({ entry, onClose }: EntryDrawerProps) {
  const navigate = useNavigate();
  const isFunction = entry?.type === "function";

  function openBuilder(): void {
    if (!entry || entry.type !== "function") return;
    onClose();
    navigate(`/builder/${encodeURIComponent(entry.id)}`);
  }

  return (
    <Drawer
      open={entry !== null}
      size={760}
      onClose={onClose}
      destroyOnHidden
      title={
        entry ? (
          <span className="drawer-title">
            {isFunction ? <code>{entry.title}</code> : entry.title}
          </span>
        ) : null
      }
      extra={
        isFunction ? (
          <Button type="primary" onClick={openBuilder}>
            Собрать вызов
          </Button>
        ) : null
      }
      styles={{ body: { paddingTop: 12 } }}
    >
      {entry?.type === "function" ? (
        <FunctionDetails entry={entry} />
      ) : entry ? (
        <ArticleDetails entry={entry} />
      ) : null}
    </Drawer>
  );
}
