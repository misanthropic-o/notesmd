"use client";

import Link from "next/link";
import { useEffect } from "react";

// F10 — граница ошибки на стороне приложения (500 / непредвиденная ошибка).
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="error-page">
      <div className="error-card">
        <div className="error-emoji">🛠️</div>
        <div className="error-code">ОШИБКА 500 · ЧТО-ТО ПОШЛО НЕ ТАК</div>
        <h1 className="error-title">Не удалось загрузить эту часть приложения.</h1>
        <p className="error-text">
          Произошла непредвиденная ошибка. Можно попробовать ещё раз — или вернуться в рабочее пространство.
        </p>
        <div className="error-actions">
          <button className="btn primary" onClick={() => reset()}>
            ↻ Попробовать снова
          </button>
          <Link href="/" className="btn" style={{ textDecoration: "none" }}>
            В рабочее пространство
          </Link>
        </div>
        <p className="muted" style={{ marginTop: 28, fontSize: 12 }}>
          {error?.message || "Неизвестная ошибка"}
        </p>
      </div>
    </div>
  );
}
