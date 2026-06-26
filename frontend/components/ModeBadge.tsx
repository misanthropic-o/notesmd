"use client";

import { useMode } from "@/lib/hooks/useMode";

// Спокойный индикатор: бэкенд недоступен → работаем на localStorage.
export default function ModeBadge() {
  const mode = useMode();
  if (mode !== "local") return null;
  return (
    <span className="mode-badge" title="Бэкенд недоступен — данные хранятся в этом браузере (localStorage).">
      💾 Локальный режим
    </span>
  );
}
