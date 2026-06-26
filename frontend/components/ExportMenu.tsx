"use client";

// F6 — Выгрузка документов. Скачивание .md / .html / .json одной страницы
// и ZIP-бэкапа всего пространства (ссылки ведут на Go-бэкенд).
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { api, downloadFile } from "@/lib/api";

export default function ExportMenu({ pageId }: { pageId?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const exportPage = async (format: "md" | "html" | "json", label: string) => {
    if (!pageId) return;
    setOpen(false);
    try {
      downloadFile(await api.exportPage(pageId, format));
      toast.success(`Экспорт: ${label}`);
    } catch (e: any) {
      toast.error(e.message || "Не удалось экспортировать");
    }
  };

  const exportAll = async () => {
    setOpen(false);
    try {
      downloadFile(await api.exportAll());
      toast.success("Экспорт: резервная копия");
    } catch (e: any) {
      toast.error(e.message || "Не удалось экспортировать");
    }
  };

  return (
    <div className="export-wrap" ref={wrap}>
      <button
        className="btn"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        ⬇ Экспорт
      </button>
      {open && (
        <div className="export-menu">
          <div className="mhead">Экспорт страницы</div>
          {pageId ? (
            <>
              <div className="mitem" onClick={() => exportPage("md", "Markdown")}>
                📄 Markdown <span className="ext">.md</span>
              </div>
              <div className="mitem" onClick={() => exportPage("html", "HTML")}>
                🅷 HTML <span className="ext">.html</span>
              </div>
              <div className="mitem" onClick={() => exportPage("json", "JSON")}>
                🗂 JSON <span className="ext">.json</span>
              </div>
            </>
          ) : (
            <div className="mitem" style={{ color: "var(--text-faint)" }}>
              Откройте страницу для экспорта
            </div>
          )}
          <div className="mhead">Всё пространство</div>
          <div className="mitem" onClick={exportAll}>
            🗜 Резервная копия <span className="ext">.json / .zip</span>
          </div>
        </div>
      )}
    </div>
  );
}
