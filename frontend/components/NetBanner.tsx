"use client";

// F8 — Баннер потери связи. Красный, когда офлайн; зелёный — когда связь
// только что восстановилась (с автоскрытием).
import { useEffect, useState } from "react";

export default function NetBanner({
  online,
  wasOffline,
  onRetry,
  onDismissReconnected,
}: {
  online: boolean;
  wasOffline: boolean;
  onRetry: () => void;
  onDismissReconnected: () => void;
}) {
  const [closed, setClosed] = useState(false);

  // Сброс ручного закрытия при новом уходе в офлайн.
  useEffect(() => {
    if (!online) setClosed(false);
  }, [online]);

  // Автоскрытие зелёного баннера "связь восстановлена".
  useEffect(() => {
    if (online && wasOffline) {
      const t = setTimeout(onDismissReconnected, 3500);
      return () => clearTimeout(t);
    }
  }, [online, wasOffline, onDismissReconnected]);

  if (closed) return null;
  if (online && !wasOffline) return null;

  if (online && wasOffline) {
    return (
      <div className="net-banner is-back" role="status">
        <span className="dot" />
        Связь восстановлена — изменения синхронизированы.
        <button className="banner-x" aria-label="Скрыть" onClick={onDismissReconnected}>
          ×
        </button>
      </div>
    );
  }

  return (
    <div className="net-banner" role="status">
      <span className="dot" />
      Связь потеряна — изменения сохранены локально и синхронизируются, когда вы снова будете онлайн.
      <button className="retry" onClick={onRetry}>
        Повторить
      </button>
      <button className="banner-x" aria-label="Скрыть" onClick={() => setClosed(true)}>
        ×
      </button>
    </div>
  );
}
