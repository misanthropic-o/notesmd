"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

import AppShell from "@/components/AppShell";
import ExportMenu from "@/components/ExportMenu";
import { api, Page } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { useScrollRestore } from "@/lib/hooks/useScrollRestore";
import { emitPagesChanged } from "@/lib/events";

const EMOJI = ["📄","🗺️","📝","💡","🎯","🧪","📥","📚","🔧","📓","🗄️","📣","🔁","🧩","🌱","🎤","✅","⭐","🔥","🚀","📌","🧠","💬","🏷️"];

type SaveState = "clean" | "dirty" | "saving" | "saved" | "error";

export default function EditorView() {
  const params = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const canEdit = !!user;
  const idParam = params.get("id") || "";

  const [page, setPage] = useState<Page | null>(null);
  const [html, setHtml] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("📄");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [editing, setEditing] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("clean");

  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ title: "", emoji: "📄", body: "", tags: [] as string[] });

  useEffect(() => {
    latest.current = { title, emoji, body, tags };
  }, [title, emoji, body, tags]);

  // F7 — восстановление прокрутки (ключ = id страницы) после загрузки.
  useScrollRestore(scrollRef, page?.id ?? "", !loading && !!page);

  // ---- загрузка страницы (по ?id, иначе самая свежая) -------------------
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("clean");

    const load = async () => {
      let id = idParam;
      if (!id) {
        const list = await api.listPages({ sort: "updated", limit: 1 });
        if (list.items.length === 0) {
          if (!cancelled) {
            setPage(null);
            setError("empty");
            setLoading(false);
          }
          return;
        }
        id = list.items[0].id;
      }
      const { page, html } = await api.getPage(id);
      if (cancelled) return;
      setPage(page);
      setHtml(html);
      setTitle(page.title);
      setEmoji(page.emoji);
      setBody(page.body);
      setTags(page.tags);
      setEditing(false);
      setLoading(false);
    };

    load().catch((e) => {
      if (cancelled) return;
      setError(e.message || "Не удалось загрузить страницу");
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [idParam]);

  // ---- сохранение -------------------------------------------------------
  const doSave = useCallback(async (): Promise<string | null> => {
    const cur = latest.current;
    if (!page) return null;
    if (!cur.title.trim()) {
      setSaveState("error");
      toast.error("Заголовок не может быть пустым");
      return null;
    }
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = undefined;
    }
    setSaveState("saving");
    try {
      const res = await api.updatePage(page.id, {
        title: cur.title,
        emoji: cur.emoji,
        body: cur.body,
        tags: cur.tags,
      });
      setPage(res.page);
      setHtml(res.html);
      setSaveState("saved");
      emitPagesChanged();
      return res.html;
    } catch (e: any) {
      setSaveState("error");
      toast.error(e.message || "Не удалось сохранить");
      return null;
    }
  }, [page]);

  // Пометить «грязным» и запланировать автосохранение (F: автосейв заметок).
  const markDirty = useCallback(() => {
    setSaveState("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void doSave(), 1200);
  }, [doSave]);

  // Немедленно сохранить (при переключении в режим чтения / Ctrl+S).
  const flushSave = useCallback(async () => {
    if (saveTimer.current || saveState === "dirty") return doSave();
    return null;
  }, [doSave, saveState]);

  // Ctrl+S / Cmd+S
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flushSave();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [flushSave]);

  // ---- редактирование текста через панель инструментов ------------------
  const applyEdit = (
    transform: (val: string, s: number, e: number) => { val: string; selStart: number; selEnd: number },
  ) => {
    const ta = taRef.current;
    if (!ta) return;
    const { value, selectionStart, selectionEnd } = ta;
    const res = transform(value, selectionStart, selectionEnd);
    setBody(res.val);
    latest.current = { ...latest.current, body: res.val };
    markDirty();
    requestAnimationFrame(() => {
      const t = taRef.current;
      if (t) {
        t.focus();
        t.setSelectionRange(res.selStart, res.selEnd);
      }
    });
  };

  const wrap = (before: string, after = before) =>
    applyEdit((val, s, e) => {
      const sel = val.slice(s, e) || "текст";
      const v = val.slice(0, s) + before + sel + after + val.slice(e);
      return { val: v, selStart: s + before.length, selEnd: s + before.length + sel.length };
    });

  const linePrefix = (prefix: string) =>
    applyEdit((val, s) => {
      const ls = val.lastIndexOf("\n", s - 1) + 1;
      const v = val.slice(0, ls) + prefix + val.slice(ls);
      return { val: v, selStart: s + prefix.length, selEnd: s + prefix.length };
    });

  const insertLink = () =>
    applyEdit((val, s, e) => {
      const sel = val.slice(s, e) || "текст ссылки";
      const ins = `[${sel}](https://)`;
      const v = val.slice(0, s) + ins + val.slice(e);
      const urlPos = s + sel.length + 3;
      return { val: v, selStart: urlPos, selEnd: urlPos + 8 };
    });

  // ---- теги / эмодзи ----------------------------------------------------
  const addTag = (raw: string) => {
    const t = raw.trim().replace(/^#/, "").toLowerCase();
    if (!t) return;
    if (!tags.includes(t)) {
      const next = [...tags, t];
      setTags(next);
      latest.current = { ...latest.current, tags: next };
      markDirty();
    }
    setTagInput("");
  };
  const removeTag = (t: string) => {
    const next = tags.filter((x) => x !== t);
    setTags(next);
    latest.current = { ...latest.current, tags: next };
    markDirty();
  };
  const pickEmoji = (em: string) => {
    setEmoji(em);
    latest.current = { ...latest.current, emoji: em };
    setShowEmoji(false);
    markDirty();
  };

  // ---- удаление ---------------------------------------------------------
  const handleDelete = async () => {
    if (!page) return;
    if (!window.confirm(`Удалить страницу «${page.title}»? Это действие необратимо.`)) return;
    try {
      await api.deletePage(page.id);
      emitPagesChanged();
      toast.success("Страница удалена");
      router.push("/");
    } catch (e: any) {
      toast.error(e.message || "Не удалось удалить");
    }
  };

  const createFirst = async () => {
    try {
      const { page } = await api.createPage({ title: "Без названия", body: "# Без названия\n\nНачните писать…", tags: [] });
      emitPagesChanged();
      router.push(`/?id=${page.id}`);
    } catch (e: any) {
      toast.error(e.message || "Не удалось создать");
    }
  };

  const statusText: Record<SaveState, string> = {
    clean: "",
    dirty: "Несохранённые изменения…",
    saving: "Сохранение…",
    saved: "Сохранено ✓",
    error: "Ошибка сохранения",
  };

  const breadcrumb = (
    <>
      <Link href="/pages" style={{ textDecoration: "none" }}>
        Страницы
      </Link>
      <span className="sep">/</span>
      <span className="current">{page ? `${emoji} ${title || "Без названия"}` : "Загрузка…"}</span>
    </>
  );

  const headerExtra = (
    <>
      <ExportMenu pageId={page?.id} />
      {page && canEdit && <MoreMenu onDelete={handleDelete} />}
    </>
  );

  return (
    <AppShell breadcrumb={breadcrumb} activeId={page?.id} headerExtra={headerExtra}>
      <div className="editor-scroll" ref={scrollRef}>
        <div className="cover" />
        <div className="editor">
          {loading && <p className="muted"><span className="spinner" />Загрузка…</p>}

          {error === "empty" && !loading && (
            <div className="callout" style={{ flexDirection: "column", alignItems: "flex-start", gap: 14 }}>
              <div style={{ display: "flex", gap: 12 }}>
                <span className="ic">📭</span>
                <div>Пока нет ни одной страницы. Создайте первую — и начните писать.</div>
              </div>
              <button className="btn primary" onClick={createFirst}>
                ＋ Создать первую страницу
              </button>
            </div>
          )}

          {error && error !== "empty" && !loading && (
            <div className="callout">
              <span className="ic">⚠️</span>
              <div>{error}</div>
            </div>
          )}

          {page && !loading && (
            <>
              <div style={{ position: "relative", display: "inline-block" }}>
                <div
                  className="doc-emoji"
                  onClick={() => canEdit && setShowEmoji((v) => !v)}
                  title={canEdit ? "Сменить значок" : undefined}
                  style={{ cursor: canEdit ? "pointer" : "default" }}
                >
                  {emoji}
                </div>
                {showEmoji && canEdit && (
                  <div className="emoji-pop">
                    {EMOJI.map((em) => (
                      <button key={em} onClick={() => pickEmoji(em)}>
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <input
                className="doc-title"
                value={title}
                aria-label="Заголовок страницы"
                placeholder="Без названия"
                readOnly={!canEdit}
                onChange={(e) => {
                  setTitle(e.target.value);
                  latest.current = { ...latest.current, title: e.target.value };
                  markDirty();
                }}
              />
              {canEdit && !title.trim() && <div className="hint" style={{ color: "var(--red)" }}>Заголовок не может быть пустым.</div>}

              <div className="doc-meta">
                <span>Изменено {new Date(page.updatedAt).toLocaleString("ru-RU")}</span>
                <span>·</span>
                <span>{page.wordCount} слов</span>
              </div>

              {/* Редактор тегов */}
              <div className="tag-editor">
                {tags.map((t) => (
                  <span key={t} className="tag-chip">
                    #{t}
                    {canEdit && (
                      <button onClick={() => removeTag(t)} aria-label={`Убрать тег ${t}`}>
                        ×
                      </button>
                    )}
                  </span>
                ))}
                {canEdit && (
                  <input
                    className="tag-add"
                    value={tagInput}
                    placeholder="+ тег"
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTag(tagInput);
                      }
                      if (e.key === "Backspace" && !tagInput && tags.length) removeTag(tags[tags.length - 1]);
                    }}
                    onBlur={() => addTag(tagInput)}
                  />
                )}
                {tags.length === 0 && !canEdit && <span className="muted" style={{ fontSize: 12 }}>без тегов</span>}
              </div>

              {/* Панель инструментов */}
              {canEdit ? (
                <div className="editor-toolbar">
                  <button className={!editing ? "is-on" : ""} title="Чтение" onClick={async () => { await flushSave(); setEditing(false); }}>
                    👁
                  </button>
                  <button className={editing ? "is-on" : ""} title="Редактировать Markdown" onClick={() => setEditing(true)}>
                    ✎
                  </button>
                  {editing && (
                    <>
                      <span className="div" />
                      <button title="Жирный" onClick={() => wrap("**")}><b>Ж</b></button>
                      <button title="Курсив" onClick={() => wrap("*")}><i>К</i></button>
                      <button title="Зачёркнутый" onClick={() => wrap("~~")}><s>З</s></button>
                      <span className="div" />
                      <button title="Заголовок 1" onClick={() => linePrefix("# ")}>H1</button>
                      <button title="Заголовок 2" onClick={() => linePrefix("## ")}>H2</button>
                      <button title="Список" onClick={() => linePrefix("- ")}>≣</button>
                      <button title="Чекбокс" onClick={() => linePrefix("- [ ] ")}>☑</button>
                      <span className="div" />
                      <button title="Ссылка" onClick={insertLink}>🔗</button>
                      <button title="Код" onClick={() => wrap("`")}>⌗</button>
                    </>
                  )}
                  <span className={"save-status" + (saveState === "saved" ? " is-saved" : saveState === "error" ? " is-error" : "")}>
                    {statusText[saveState]}
                  </span>
                </div>
              ) : (
                <div className="editor-toolbar">
                  <span className="muted" style={{ padding: "5px 8px", fontSize: 13 }}>
                    🔒 <Link href="/auth" style={{ color: "var(--accent)" }}>Войдите</Link>, чтобы редактировать
                  </span>
                </div>
              )}

              {editing ? (
                <textarea
                  ref={taRef}
                  value={body}
                  onChange={(e) => {
                    setBody(e.target.value);
                    latest.current = { ...latest.current, body: e.target.value };
                    markDirty();
                  }}
                  spellCheck={false}
                  placeholder="Пишите в Markdown…"
                  className="md-input"
                />
              ) : (
                // Markdown, отрендеренный goldmark на сервере (HTML экранирован — XSS-safe).
                <div className="md-rendered" dangerouslySetInnerHTML={{ __html: html }} />
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}

// Меню «⋯» в шапке: удаление страницы.
function MoreMenu({ onDelete }: { onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <div className="more-wrap" ref={wrap}>
      <button className="icon-btn" title="Ещё" onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>
        ⋯
      </button>
      {open && (
        <div className="more-menu">
          <div className="mitem danger" onClick={() => { setOpen(false); onDelete(); }}>
            🗑 Удалить страницу
          </div>
        </div>
      )}
    </div>
  );
}
