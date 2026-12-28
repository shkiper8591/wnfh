import {
  CaretDownOutlined,
  CaretRightOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import type { CSSProperties, ReactNode } from "react";
import type { ScenarioTreeEntry } from "../../../shared/api";
import type { ScenarioFileInfo } from "../../domain/scenarioFiles";

interface ScenarioFileTreeProps {
  entries: ScenarioTreeEntry[];
  collapsed: ReadonlySet<string>;
  activePath: string | null;
  dirtyPaths: ReadonlySet<string>;
  openingPath: string | null;
  onToggleDirectory(path: string): void;
  onOpen(path: string): void;
}

function rowStyle(depth: number): CSSProperties {
  return { paddingLeft: 8 + depth * 14 };
}

function FileStatus({
  dirty,
  opening,
}: {
  dirty: boolean;
  opening: boolean;
}) {
  if (opening) {
    return <LoadingOutlined spin className="editor-tree-spinner" />;
  }
  if (dirty) {
    return (
      <span
        className="editor-tree-dirty"
        title="Есть несохранённые изменения"
        aria-label="Есть несохранённые изменения"
      />
    );
  }
  return null;
}

function TreeBranch({
  entries,
  depth,
  ...props
}: ScenarioFileTreeProps & { depth: number }) {
  return (
    <>
      {entries.map((entry) => {
        if (entry.type === "directory") {
          const isCollapsed = props.collapsed.has(entry.path);
          return (
            <div key={entry.path} role="treeitem" aria-expanded={!isCollapsed}>
              <button
                type="button"
                className="editor-tree-row editor-tree-directory"
                style={rowStyle(depth)}
                onClick={() => props.onToggleDirectory(entry.path)}
                title={entry.path}
              >
                {isCollapsed ? (
                  <CaretRightOutlined className="editor-tree-caret" />
                ) : (
                  <CaretDownOutlined className="editor-tree-caret" />
                )}
                {isCollapsed ? (
                  <FolderOutlined className="editor-tree-folder" />
                ) : (
                  <FolderOpenOutlined className="editor-tree-folder" />
                )}
                <span className="editor-tree-label">{entry.name}</span>
              </button>
              {!isCollapsed && entry.children ? (
                <TreeBranch
                  {...props}
                  entries={entry.children}
                  depth={depth + 1}
                />
              ) : null}
            </div>
          );
        }

        const active = props.activePath === entry.path;
        return (
          <div key={entry.path} role="treeitem" aria-selected={active}>
            <button
              type="button"
              data-testid="scenario-file"
              data-path={entry.path}
              className={
                active
                  ? "editor-tree-row editor-tree-file is-active"
                  : "editor-tree-row editor-tree-file"
              }
              style={rowStyle(depth)}
              title={entry.path}
              onClick={() => props.onOpen(entry.path)}
            >
              <FileTextOutlined className="editor-tree-file-icon" />
              <span className="editor-tree-label">{entry.name}</span>
              <FileStatus
                dirty={props.dirtyPaths.has(entry.path)}
                opening={props.openingPath === entry.path}
              />
            </button>
          </div>
        );
      })}
    </>
  );
}

export function ScenarioFileTree(props: ScenarioFileTreeProps) {
  if (props.entries.length === 0) {
    return <div className="editor-tree-empty">В scripts пока нет .rpy</div>;
  }
  return (
    <div className="editor-tree" role="tree" aria-label="Файлы сценариев">
      <TreeBranch {...props} depth={0} />
    </div>
  );
}

interface ScenarioFileListProps {
  files: ScenarioFileInfo[];
  activePath: string | null;
  dirtyPaths: ReadonlySet<string>;
  openingPath: string | null;
  emptyText?: ReactNode;
  onOpen(path: string): void;
  testIdPrefix?: string;
}

export function ScenarioFileList({
  files,
  activePath,
  dirtyPaths,
  openingPath,
  emptyText = "Файлы не найдены",
  onOpen,
  testIdPrefix = "scenario-filter-file",
}: ScenarioFileListProps) {
  if (files.length === 0) {
    return <div className="editor-tree-empty">{emptyText}</div>;
  }
  return (
    <div className="editor-tree editor-tree-flat" role="tree" aria-label="Файлы сценариев">
      {files.map((file) => {
        const active = activePath === file.path;
        return (
          <div key={file.path} role="treeitem" aria-selected={active}>
            <button
              type="button"
              data-testid={testIdPrefix}
              data-path={file.path}
              className={
                active
                  ? "editor-tree-row editor-tree-file editor-flat-file is-active"
                  : "editor-tree-row editor-tree-file editor-flat-file"
              }
              title={file.path}
              onClick={() => onOpen(file.path)}
            >
              <FileTextOutlined className="editor-tree-file-icon" />
              <span className="editor-flat-copy">
                <span className="editor-tree-label">{file.name}</span>
                <span className="editor-flat-path">{file.directory}</span>
              </span>
              <FileStatus
                dirty={dirtyPaths.has(file.path)}
                opening={openingPath === file.path}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}
