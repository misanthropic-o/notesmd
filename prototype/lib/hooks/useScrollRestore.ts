// F7 — Сохранение позиции прокрутки.
// Запоминаем scrollTop контейнера для конкретного ключа (например, id страницы)
// и восстанавливаем его при повторном открытии. Значение живёт в sessionStorage.
"use client";

import { RefObject, useEffect } from "react";

export function useScrollRestore(ref: RefObject<HTMLElement | null>, key: string, ready = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !key || !ready) return;
    const storageKey = `notesmd:scroll:${key}`;

    // Восстановить сохранённую позицию.
    const saved = sessionStorage.getItem(storageKey);
    if (saved) el.scrollTop = parseInt(saved, 10) || 0;

    // Сохранять позицию с лёгким троттлингом.
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        sessionStorage.setItem(storageKey, String(el.scrollTop));
        raf = 0;
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
      sessionStorage.setItem(storageKey, String(el.scrollTop));
    };
  }, [ref, key, ready]);
}
