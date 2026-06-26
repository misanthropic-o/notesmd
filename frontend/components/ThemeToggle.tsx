"use client";

import { useTheme } from "@/lib/hooks/useTheme";

// Переключатель светлой/тёмной темы.
export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      className="icon-btn theme-toggle"
      onClick={toggle}
      title={dark ? "Светлая тема" : "Тёмная тема"}
      aria-label={dark ? "Включить светлую тему" : "Включить тёмную тему"}
    >
      {dark ? "☀️" : "🌙"}
    </button>
  );
}
