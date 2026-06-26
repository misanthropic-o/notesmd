"use client";

// F5 — Модалка с обратным отсчётом. Появляется после простоя (F4) и
// автоматически выходит из сессии, если пользователь не ответил.
import { useEffect } from "react";

export default function IdleModal({
  open,
  remaining,
  total,
  onStay,
  onLogout,
}: {
  open: boolean;
  remaining: number; // секунд осталось
  total: number; // секунд всего (для кольца прогресса)
  onStay: () => void;
  onLogout: () => void;
}) {
  // Esc = "я на месте".
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onStay();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onStay]);

  if (!open) return null;

  const pct = Math.max(0, Math.min(100, (remaining / total) * 100));
  const ring = {
    background: `radial-gradient(closest-side, var(--surface) 78%, transparent 79% 100%),
      conic-gradient(var(--accent) ${pct}%, var(--border) 0)`,
  } as React.CSSProperties;
  const mm = Math.floor(remaining / 60);
  const ss = String(remaining % 60).padStart(2, "0");

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onStay()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="idle-title">
        <div className="ring" style={ring}>
          {mm}:{ss}
        </div>
        <h3 id="idle-title">Вы ещё здесь?</h3>
        <p>Вы давно неактивны. Сейчас будет выполнен автоматический выход, чтобы защитить ваши заметки.</p>
        <div className="actions">
          <button className="btn" onClick={onLogout}>
            Выйти
          </button>
          <button className="btn primary" onClick={onStay}>
            Я на месте
          </button>
        </div>
      </div>
    </div>
  );
}
