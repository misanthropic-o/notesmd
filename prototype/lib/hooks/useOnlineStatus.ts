// F8 — Оповещение о потере связи.
// Слушаем события online/offline браузера и дополнительно периодически
// пингуем /api/health, чтобы поймать случай "сеть есть, а сервер недоступен".
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";

export function useOnlineStatus(pollMs = 15000) {
  const [online, setOnline] = useState(true);
  const [wasOffline, setWasOffline] = useState(false);
  const prev = useRef(true);

  const check = useCallback(async () => {
    let ok = typeof navigator === "undefined" ? true : navigator.onLine;
    if (ok) {
      try {
        await api.health();
        ok = true;
      } catch {
        ok = false;
      }
    }
    setOnline((cur) => {
      if (!ok && cur) prev.current = true; // переход online -> offline
      if (ok && !cur) setWasOffline(true); // только что вернулись
      return ok;
    });
  }, []);

  useEffect(() => {
    const goOffline = () => setOnline(false);
    const goOnline = () => check();
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    check();
    const id = setInterval(check, pollMs);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
      clearInterval(id);
    };
  }, [check, pollMs]);

  const dismissReconnected = () => setWasOffline(false);

  return { online, wasOffline, retry: check, dismissReconnected };
}
