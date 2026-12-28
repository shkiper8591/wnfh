import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button, Result } from "antd";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Ошибка интерфейса:", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="boot-screen">
          <Result
            status="error"
            title="Интерфейс дал сбой"
            subTitle={this.state.error.message}
            extra={
              <Button type="primary" onClick={() => window.location.reload()}>
                Перезагрузить
              </Button>
            }
          />
        </div>
      );
    }
    return this.props.children;
  }
}
