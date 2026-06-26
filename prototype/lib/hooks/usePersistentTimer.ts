// F11 — Таймер сессии, который НЕ сбрасывается при перезагрузке страницы.
// Момент старта сессии хранится в localStorage; на экране показываем,
// сколько прошло с этого момента. Перезагрузка/повторное открытие вкладки
// не обнуляют таймер.
"use client";

import { useEffect, useState } from "react";

const KEY = "notesmd:session-start";

function getStart(): number {
  if (typeof window === "undefined") return Date.now();
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n)) return n;
  }
  const now = Date.now();
  localStorage.setItem(KEY, String(now));
  return now;
}

function format(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function usePersistentTimer() {
  const [elapsed, setElapsed] = useState("00:00:00");

  useEffect(() => {
    const start = getStart();
    const tick = () => setElapsed(format(Date.now() - start));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const reset = () => {
    localStorage.setItem(KEY, String(Date.now()));
    setElapsed("00:00:00");
  };

  return { elapsed, reset };
}
