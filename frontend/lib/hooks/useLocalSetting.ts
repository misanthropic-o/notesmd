// Настройка, сохраняемая в localStorage и синхронизируемая между компонентами
// (и вкладками). Используется, например, для тайм-аута бездействия, который
// меняется в /settings и сразу применяется в шапке (idle-таймер).
"use client";

import { useCallback, useEffect, useState } from "react";

const EVT = "notesmd:setting-change";

export function useLocalSetting<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(initial);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) setValue(JSON.parse(raw) as T);
    } catch {}

    const onCustom = (e: Event) => {
      const ce = e as CustomEvent<{ key: string; value: T }>;
      if (ce.detail?.key === key) setValue(ce.detail.value);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === key && e.newValue != null) {
        try {
          setValue(JSON.parse(e.newValue) as T);
        } catch {}
      }
    };
    window.addEventListener(EVT, onCustom as EventListener);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVT, onCustom as EventListener);
      window.removeEventListener("storage", onStorage);
    };
  }, [key]);

  const set = useCallback(
    (v: T) => {
      setValue(v);
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {}
      window.dispatchEvent(new CustomEvent(EVT, { detail: { key, value: v } }));
    },
    [key],
  );

  return [value, set];
}
