import { CopyButton } from "./CopyButton";

interface CodeBlockProps {
  code: string;
  copy?: boolean;
  testId?: string;
}

export function CodeBlock({ code, copy = true, testId }: CodeBlockProps) {
  return (
    <div className="code-block">
      <pre>
        <code data-testid={testId}>{code}</code>
      </pre>
      {copy ? (
        <CopyButton
          text={code}
          label="Скопировать код"
          iconOnly
          className="copy-button"
        />
      ) : null}
    </div>
  );
}
