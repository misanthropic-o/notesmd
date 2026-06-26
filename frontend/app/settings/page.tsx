"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";

import AppShell, { IDLE_MIN_KEY } from "@/components/AppShell";
import { api, downloadFile } from "@/lib/api";
import { useLocalSetting } from "@/lib/hooks/useLocalSetting";
import * as v from "@/lib/validation";

// Поле с кастомной валидацией (F2): меняет класс is-valid / is-error и подсказку.
function Field({
  label,
  value,
  onChange,
  state,
  placeholder,
  counter,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  state: v.FieldState;
  placeholder?: string;
  counter?: string;
}) {
  const cls = state.validity === "valid" ? "is-valid" : state.validity === "error" ? "is-error" : "";
  return (
    <div className={"field " + cls}>
      <label>
        {label} {counter && <span className="counter">{counter}</span>}
      </label>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {state.message && <div className="hint">{state.message}</div>}
    </div>
  );
}

export default function SettingsPage() {
  const [name, setName] = useState("notes.md");
  const [slug, setSlug] = useState("moi-zametki");
  const [email, setEmail] = useState("");
  const [online, setOnline] = useState(true);
  const [idleMin, setIdleMin] = useLocalSetting<number>(IDLE_MIN_KEY, 1);

  const nameState = v.workspaceName(name);
  const slugState = v.slug(slug);
  const emailState = v.email(email);

  useEffect(() => {
    api.health().then(() => setOnline(true)).catch(() => setOnline(false));
  }, []);

  // F2 — финальная проверка на сервере перед сохранением.
  const saveWorkspace = async () => {
    if (nameState.validity === "error" || slugState.validity === "error" || emailState.validity === "error") {
      toast.error("Исправьте ошибки в форме");
      return;
    }
    try {
      const res = await api.validateWorkspace({ name, slug, email });
      if (res.ok) toast.success("Настройки сохранены (валидация сервера пройдена)");
      else toast.error(Object.values(res.errors)[0] || "Сервер отклонил данные");
    } catch (e: any) {
      toast.error(e.message || "Сервер недоступен");
    }
  };

  const exportAll = async () => {
    try {
      downloadFile(await api.exportAll());
      toast.success("Экспорт всего пространства");
    } catch (e: any) {
      toast.error(e.message || "Не удалось экспортировать");
    }
  };

  const breadcrumb = <span className="current">⚙️ Настройки и экспорт</span>;

  return (
    <AppShell breadcrumb={breadcrumb}>
      <div className="editor-scroll">
        <div className="set-wrap">
          <h1>Настройки и экспорт</h1>

          {/* F6 — экспорт */}
          <div className="card">
            <h2>Экспорт</h2>
            <p className="sub">Скачайте свои страницы. ZIP содержит .md-файлы и backup.json.</p>
            <div className="opt-row">
              <div className="grow">
                <div className="name">🗜 Резервная копия всего пространства</div>
                <div className="desc">Все страницы в Markdown + JSON-бэкап в одном архиве.</div>
              </div>
              <button className="btn primary" onClick={exportAll}>
                Экспорт ZIP
              </button>
            </div>
            <div className="opt-row">
              <div className="grow">
                <div className="name">📄 Отдельные страницы</div>
                <div className="desc">Откройте страницу и используйте меню «Экспорт» (md / html / json).</div>
              </div>
            </div>
          </div>

          {/* F2 — кастомная валидация */}
          <div className="card">
            <h2>Название и адрес пространства</h2>
            <p className="sub">Кастомная валидация — на клиенте и на сервере (Go).</p>

            <Field
              label="Название пространства"
              value={name}
              onChange={setName}
              state={nameState}
              counter={`${name.trim().length} / 50`}
            />
            <Field label="Адрес (slug) пространства" value={slug} onChange={setSlug} state={slugState} />
            <Field
              label="Резервный e-mail"
              value={email}
              onChange={setEmail}
              state={emailState}
              placeholder="you@example.com"
            />
            <button className="btn primary" onClick={saveWorkspace} style={{ marginTop: 6 }}>
              Сохранить
            </button>
          </div>

          {/* F11 + F4 — сессия */}
          <div className="card">
            <h2>Сессия</h2>
            <p className="sub">Таймер сессии в шапке продолжает идти даже после перезагрузки страницы.</p>
            <div className="opt-row">
              <div className="grow">
                <div className="name">Тайм-аут бездействия</div>
                <div className="desc">Через сколько простоя показывать модалку с обратным отсчётом (30 сек на ответ).</div>
              </div>
              <select className="inp" value={idleMin} onChange={(e) => setIdleMin(Number(e.target.value))}>
                <option value={1}>1 минута</option>
                <option value={5}>5 минут</option>
                <option value={10}>10 минут</option>
                <option value={30}>30 минут</option>
              </select>
            </div>
          </div>

          {/* F8 — соединение */}
          <div className="card">
            <h2>Соединение</h2>
            <p className="sub">Приложение предупреждает о потере связи и сохраняет данные локально.</p>
            <div className="opt-row">
              <div className="status-row">
                <span className={"status-led " + (online ? "led-on" : "led-off")} />
                {online ? "Онлайн — сервер доступен" : "Офлайн — сервер недоступен"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
