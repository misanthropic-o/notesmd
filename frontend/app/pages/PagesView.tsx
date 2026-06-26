"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

import AppShell from "@/components/AppShell";
import ExportMenu from "@/components/ExportMenu";
import { api, ListResult } from "@/lib/api";
import { emitPagesChanged } from "@/lib/events";
import { useAuth } from "@/components/AuthProvider";

type Sort = "updated" | "created" | "title";
const SORT_LABEL: Record<Sort, string> = {
  updated: "по изменению",
  created: "по дате создания",
  title: "по названию",
};
const LIMIT = 6;

// F1 (поиск + фильтрация + сортировка) и F9 (пагинация) — полноценная таблица.
export default function PagesView() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();

  const [search, setSearch] = useState(params.get("search") || "");
  const [tag, setTag] = useState<string>(params.get("tag") || "");
  const [sort, setSort] = useState<Sort>("updated");
  const [page, setPage] = useState(1);

  const [allTags, setAllTags] = useState<string[]>([]);
  const [data, setData] = useState<ListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [showFilter, setShowFilter] = useState(false);

  useEffect(() => {
    api.tags().then((r) => setAllTags(r.tags)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    api
      .listPages({ search, tag, sort, page, limit: LIMIT })
      .then(setData)
      .catch((e) => toast.error(e.message || "Не удалось загрузить список"))
      .finally(() => setLoading(false));
  }, [search, tag, sort, page]);

  // Дебаунс поиска; смена фильтра/сортировки/страницы — сразу.
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  // Любая смена критерия возвращает на 1-ю страницу.
  useEffect(() => {
    setPage(1);
  }, [search, tag, sort]);

  const createPage = async () => {
    if (!user) {
      toast("Войдите, чтобы создавать страницы");
      router.push("/auth");
      return;
    }
    try {
      const { page } = await api.createPage({ title: "Без названия", body: "# Без названия\n\nНачните писать…", tags: [] });
      emitPagesChanged();
      router.push(`/?id=${page.id}`);
    } catch (e: any) {
      toast.error(e.message || "Не удалось создать страницу");
    }
  };

  const deleteRow = async (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Удалить страницу «${title}»?`)) return;
    try {
      await api.deletePage(id);
      emitPagesChanged();
      toast.success("Страница удалена");
      load();
    } catch (err: any) {
      toast.error(err.message || "Не удалось удалить");
    }
  };

  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const from = total === 0 ? 0 : (page - 1) * LIMIT + 1;
  const to = Math.min(page * LIMIT, total);

  const rel = (iso: string) => new Date(iso).toLocaleDateString("ru-RU");

  const breadcrumb = <span className="current">🗂️ Все страницы</span>;

  return (
    <AppShell breadcrumb={breadcrumb} headerExtra={<ExportMenu />}>
      <div className="editor-scroll">
        <div className="pv-wrap">
          <div className="pv-head">
            <h1>Все страницы</h1>
            <span className="count">{total} стр.</span>
          </div>

          {/* F1 — панель поиска / фильтра / сортировки */}
          <div className="toolbar">
            <div className="search-lg">
              <span className="ic">⌕</span>
              <input
                type="text"
                placeholder="Поиск по названию или тексту…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button className={"tbtn" + (tag ? " is-on" : "")} onClick={() => setShowFilter((v) => !v)}>
              ⚙ Фильтр{tag ? ": #" + tag : ""}
            </button>
            <button
              className="tbtn"
              onClick={() => setSort((s) => (s === "updated" ? "created" : s === "created" ? "title" : "updated"))}
            >
              ↕ Сортировка: {SORT_LABEL[sort]}
            </button>
            <button className="btn primary" onClick={createPage}>
              ＋ Новая страница
            </button>
          </div>

          {showFilter && (
            <div className="filter-menu" style={{ marginLeft: 0, marginRight: 0 }}>
              <div className="row" style={{ display: "block" }}>
                <label style={{ marginBottom: 6, display: "block" }}>Теги</label>
                <div className="chip-row">
                  <span className={"chip" + (tag === "" ? " is-on" : "")} onClick={() => setTag("")}>
                    все
                  </span>
                  {allTags.map((t) => (
                    <span key={t} className={"chip" + (tag === t ? " is-on" : "")} onClick={() => setTag(t)}>
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* F1 — активные фильтры */}
          {(search || tag) && (
            <div className="active-filters">
              <span className="lbl">Фильтры:</span>
              {search && (
                <span className="ftag">
                  Поиск: «{search}» <span className="x" onClick={() => setSearch("")}>×</span>
                </span>
              )}
              {tag && (
                <span className="ftag">
                  Тег: #{tag} <span className="x" onClick={() => setTag("")}>×</span>
                </span>
              )}
              <a
                href="#"
                style={{ fontSize: 12, color: "var(--accent)", textDecoration: "none" }}
                onClick={(e) => {
                  e.preventDefault();
                  setSearch("");
                  setTag("");
                }}
              >
                Сбросить всё
              </a>
            </div>
          )}

          <table className="pv">
            <thead>
              <tr>
                <th style={{ width: "42%" }}>Название</th>
                <th>Теги</th>
                <th>Слов</th>
                <th>Изменено</th>
                <th aria-label="Действия"></th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="muted"><span className="spinner" />Загрузка…</td>
                </tr>
              )}
              {!loading && data?.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">Ничего не найдено.</td>
                </tr>
              )}
              {!loading &&
                data?.items.map((p) => (
                  <tr key={p.id} style={{ cursor: "pointer" }} onClick={() => router.push(`/?id=${p.id}`)}>
                    <td className="ttl">
                      {p.emoji} {p.title}
                    </td>
                    <td>
                      {p.tags.map((t) => (
                        <span key={t} className="tag-pill" style={{ marginRight: 4 }}>
                          #{t}
                        </span>
                      ))}
                    </td>
                    <td>{p.wordCount}</td>
                    <td>{rel(p.updatedAt)}</td>
                    <td style={{ textAlign: "right" }}>
                      {user && (
                        <button className="row-del" title="Удалить" onClick={(e) => deleteRow(p.id, p.title, e)}>
                          🗑
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>

          {/* F9 — пагинация */}
          <nav className="pager-lg" aria-label="Пагинация">
            <button className="pg-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              ‹
            </button>
            <div className="pages">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  className={"pg-num" + (n === page ? " is-current" : "")}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <button className="pg-btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              ›
            </button>
            <span className="pg-info" style={{ marginLeft: "auto", fontSize: 12, color: "var(--text-faint)" }}>
              Показано {from}–{to} из {total} · по {LIMIT} на странице
            </span>
          </nav>
        </div>
      </div>
    </AppShell>
  );
}
