import { useEffect, useRef, useState } from "react";
import { App, Button } from "antd";
import { CheckOutlined, CopyOutlined } from "@ant-design/icons";
import { hubApi } from "../api/hub";

interface CopyButtonProps {
  text: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
}

export function CopyButton({
  text,
  label = "Скопировать",
  iconOnly = false,
  className,
}: CopyButtonProps) {
  const { message } = App.useApp();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (timer.current !== undefined) window.clearTimeout(timer.current);
    },
    [],
  );

  async function copy(): Promise<void> {
    try {
      await hubApi.copyText(text);
      message.success("Скопировано");
      setCopied(true);
      if (timer.current !== undefined) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Не удалось скопировать");
    }
  }

  return (
    <Button
      type="text"
      size="small"
      className={className}
      icon={copied ? <CheckOutlined /> : <CopyOutlined />}
      aria-label={label}
      onClick={() => void copy()}
    >
      {iconOnly ? null : copied ? "Готово" : label}
    </Button>
  );
}
