"use client";

import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "notesmd:theme";

// Тема приложения. Начальное значение уже выставлено инлайн-скриптом в <head>
// (без вспышки), здесь только читаем/переключаем и сохраняем выбор.
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const cur = (document.documentElement.getAttribute("data-theme") as Theme) || "light";
    setThemeState(cur);

    // Если пользователь не выбирал тему вручную — следуем за системной.
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => {
      if (!localStorage.getItem(KEY)) {
        const t: Theme = e.matches ? "dark" : "light";
        document.documentElement.setAttribute("data-theme", t);
        setThemeState(t);
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const setTheme = (t: Theme) => {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(KEY, t);
    setThemeState(t);
  };
  const toggle = () => setTheme(theme === "dark" ? "light" : "dark");

  return { theme, toggle, setTheme };
}
