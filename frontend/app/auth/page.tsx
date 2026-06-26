"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

import { useAuth } from "@/components/AuthProvider";
import ThemeToggle from "@/components/ThemeToggle";
import { ValidationError } from "@/lib/api";
import * as v from "@/lib/validation";

type Tab = "login" | "register";

function Field({
  label,
  type = "text",
  value,
  onChange,
  state,
  placeholder,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  state: v.FieldState;
  placeholder?: string;
}) {
  const cls = state.validity === "valid" ? "is-valid" : state.validity === "error" ? "is-error" : "";
  return (
    <div className={"field " + cls}>
      <label>{label}</label>
      <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {state.message && <div className="hint">{state.message}</div>}
    </div>
  );
}

export default function AuthPage() {
  const router = useRouter();
  const { user, loading, login, register } = useAuth();
  const [tab, setTab] = useState<Tab>("login");
  const [busy, setBusy] = useState(false);

  // Уже вошли — уводим в приложение.
  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [loading, user, router]);

  // login
  const [lEmail, setLEmail] = useState("");
  const [lPass, setLPass] = useState("");

  // register
  const [rName, setRName] = useState("");
  const [rEmail, setREmail] = useState("");
  const [rPass, setRPass] = useState("");
  const [accept, setAccept] = useState(false);

  // ошибки полей, пришедшие с сервера
  const [srv, setSrv] = useState<Record<string, string>>({});

  const merge = (base: v.FieldState, field: string): v.FieldState =>
    srv[field] ? { validity: "error", message: srv[field] } : base;

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSrv({});
    if (v.email(lEmail, true).validity === "error" || !lPass) {
      toast.error("Введите e-mail и пароль");
      return;
    }
    setBusy(true);
    try {
      await login(lEmail, lPass);
      toast.success("Вы вошли");
      router.push("/");
    } catch (err: any) {
      if (err instanceof ValidationError) setSrv(err.errors);
      toast.error(err.message || "Не удалось войти");
    } finally {
      setBusy(false);
    }
  };

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSrv({});
    if (
      v.nonEmpty(rName).validity !== "valid" ||
      v.email(rEmail, true).validity !== "valid" ||
      v.password(rPass).validity !== "valid"
    ) {
      toast.error("Заполните форму корректно");
      return;
    }
    if (!accept) {
      toast.error("Примите условия использования");
      return;
    }
    setBusy(true);
    try {
      await register(rName, rEmail, rPass);
      toast.success("Аккаунт создан");
      router.push("/");
    } catch (err: any) {
      if (err instanceof ValidationError) setSrv(err.errors);
      toast.error(err.message || "Не удалось зарегистрироваться");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div style={{ position: "fixed", top: 14, right: 14 }}>
        <ThemeToggle />
      </div>
      <div className="auth-card">
        <div className="auth-brand">
          <span className="avatar">md</span> notes.md
        </div>

        <div className="auth-box">
          <div className="auth-tabs" role="tablist">
            <button className={"auth-tab" + (tab === "login" ? " is-active" : "")} onClick={() => { setTab("login"); setSrv({}); }}>
              Вход
            </button>
            <button className={"auth-tab" + (tab === "register" ? " is-active" : "")} onClick={() => { setTab("register"); setSrv({}); }}>
              Регистрация
            </button>
          </div>

          {tab === "login" ? (
            <form className="auth-form" onSubmit={submitLogin}>
              <h1>С возвращением</h1>
              <p className="lead">Войдите, чтобы создавать и редактировать заметки.</p>
              <Field label="E-mail" type="email" value={lEmail} onChange={setLEmail} state={merge(v.email(lEmail), "email")} placeholder="you@example.com" />
              <Field label="Пароль" type="password" value={lPass} onChange={setLPass} state={merge(v.password(lPass), "password")} />
              <button type="submit" className="btn primary" disabled={busy}>
                {busy ? "Входим…" : "Войти"}
              </button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={submitRegister}>
              <h1>Создать аккаунт</h1>
              <p className="lead">Бесплатно. Все заметки в одном месте.</p>
              <Field label="Имя" value={rName} onChange={setRName} state={merge(v.nonEmpty(rName), "name")} placeholder="Александр" />
              <Field label="E-mail" type="email" value={rEmail} onChange={setREmail} state={merge(v.email(rEmail), "email")} placeholder="you@example.com" />
              <Field label="Пароль" type="password" value={rPass} onChange={setRPass} state={merge(v.password(rPass), "password")} placeholder="мин. 8 символов и цифра" />
              <div className="auth-row" style={{ marginTop: 8 }}>
                <label>
                  <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} /> Принимаю{" "}
                  <a href="#">условия использования</a>
                </label>
              </div>
              <button type="submit" className="btn primary" disabled={busy}>
                {busy ? "Создаём…" : "Зарегистрироваться"}
              </button>
            </form>
          )}
        </div>

        <div className="auth-foot">
          Реальная авторизация (bcrypt + сессии) · <Link href="/">продолжить без входа →</Link>
        </div>
      </div>
    </div>
  );
}
