import { useEffect, useState } from "react";
import { Button, Result, Spin } from "antd";
import { useHub } from "../app/HubContext";
import { hubApi } from "../api/hub";

export default function SchemesPage() {
  const { refreshStatus } = useHub();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    setUrl(null);
    setLoaded(false);
    hubApi
      .schemesUrl()
      .then((value) => {
        if (active) setUrl(value);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <div className="schemes-page" data-testid="schemes-page">
      {error ? (
        <Result
          status="warning"
          title="СхемМастер не загрузился"
          subTitle={error}
          extra={
            <Button
              type="primary"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Повторить
            </Button>
          }
        />
      ) : null}
      {!error && !loaded ? (
        <div className="schemes-overlay">
          <Spin />
        </div>
      ) : null}
      {url && !error ? (
        <iframe
          key={`${url}:${attempt}`}
          data-testid="schemes-frame"
          src={url}
          title="СхемМастер"
          onLoad={() => {
            setLoaded(true);
            void refreshStatus();
          }}
        />
      ) : null}
    </div>
  );
}
