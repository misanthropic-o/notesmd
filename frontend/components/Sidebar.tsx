"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, Page } from "@/lib/api";
import { emitPagesChanged, onPagesChanged } from "@/lib/events";
import { useAuth } from "./AuthProvider";

// Боковая панель: живой список страниц + поиск (F1), который перебрасывает
// в полноценную таблицу /pages с фильтрацией и пагинацией.
export default function Sidebar({ activeId }: { activeId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const [pages, setPages] = useState<Page[]>([]);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(() => {
    api
      .listPages({ sort: "updated", limit: 8 })
      .then((r) => setPages(r.items))
      .catch(() => {});
  }, []);

  // Загрузка + автообновление при изменениях страниц где угодно в приложении.
  useEffect(() => {
    refresh();
    return onPagesChanged(refresh);
  }, [refresh]);

  const createPage = async () => {
    if (!user) {
      toast("Войдите, чтобы создавать страницы");
      router.push("/auth");
      return;
    }
    setCreating(true);
    try {
      const { page } = await api.createPage({
        title: "Без названия",
        body: "# Без названия\n\nНачните писать…",
        tags: [],
      });
      emitPagesChanged();
      router.push(`/?id=${page.id}`);
      toast.success("Страница создана");
    } catch (e: any) {
      toast.error(e.message || "Не удалось создать страницу");
    } finally {
      setCreating(false);
    }
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/pages?search=${encodeURIComponent(q)}`);
  };

  const rel = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return "сейчас";
    if (m < 60) return `${m}м`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}ч`;
    return `${Math.floor(h / 24)}д`;
  };

  return (
    <aside className="sidebar">
      <div className="workspace">
        <span className="avatar">md</span>
        <span>notes.md</span>
        <span className="chev">▾</span>
      </div>

      {/* F1 — поиск */}
      <form className="sidebar-search" onSubmit={submitSearch}>
        <span className="icon-search">⌕</span>
        <input
          type="text"
          placeholder="Поиск по страницам…"
          aria-label="Поиск по страницам"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="filter-btn" type="submit" aria-label="Искать" title="Искать">
          ⌕
        </button>
      </form>

      {/* Создание новой страницы */}
      <div className="sidebar-new">
        <button onClick={createPage} disabled={creating}>
          <span style={{ fontSize: 15 }}>＋</span> {creating ? "Создаём…" : "Новая страница"}
        </button>
      </div>

      <div className="side-section">Страницы</div>
      <ul className="page-list">
        {pages.map((p) => (
          <li
            key={p.id}
            className={"page-item" + (p.id === activeId ? " is-active" : "")}
            onClick={() => router.push(`/?id=${p.id}`)}
          >
            <span className="emoji">{p.emoji}</span> {p.title}
            <span className="meta">{rel(p.updatedAt)}</span>
          </li>
        ))}
        {pages.length === 0 && (
          <li className="page-item" style={{ color: "var(--text-faint)" }}>
            Список пуст или сервер недоступен
          </li>
        )}
      </ul>

      <div className="side-section" style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
        Ещё
      </div>
      <ul className="page-list" style={{ flex: "0 0 auto" }}>
        <NavItem href="/pages" emoji="🗂️" label="Все страницы" active={pathname === "/pages"} />
        <NavItem href="/settings" emoji="⚙️" label="Настройки и экспорт" active={pathname === "/settings"} />
        <NavItem href="/auth" emoji="🚪" label="Вход / выход" active={pathname === "/auth"} />
      </ul>

      {/* F3 — упоминание используемой библиотеки */}
      <div className="lib-note">
        Markdown рендерит <code>goldmark</code> · уведомления — <code>react-hot-toast</code>
      </div>
    </aside>
  );
}

function NavItem({ href, emoji, label, active }: { href: string; emoji: string; label: string; active: boolean }) {
  return (
    <li className={"page-item" + (active ? " is-active" : "")}>
      <Link href={href} style={{ textDecoration: "none", display: "flex", gap: 7, alignItems: "center", width: "100%" }}>
        <span className="emoji">{emoji}</span> {label}
      </Link>
    </li>
  );
}
