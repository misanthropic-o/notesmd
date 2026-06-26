"use client";

// Виджет аккаунта в шапке: аватар + имя и выпадающее меню
// (профиль / настройки / выход). Если не авторизован — кнопка «Войти».
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "./AuthProvider";

export default function AccountMenu() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  if (loading) {
    return <div className="acct-skeleton" aria-hidden />;
  }

  if (!user) {
    return (
      <Link href="/auth" className="btn primary" style={{ textDecoration: "none" }}>
        Войти
      </Link>
    );
  }

  const onLogout = async () => {
    setOpen(false);
    await logout();
    toast.success("Вы вышли из аккаунта");
    router.push("/auth");
  };

  return (
    <div className="acct-wrap" ref={wrap}>
      <button className="acct-btn" onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} title={user.email}>
        <span className="acct-avatar">{user.avatarEmoji}</span>
        <span className="acct-name">{user.name}</span>
        <span className="chev">▾</span>
      </button>
      {open && (
        <div className="acct-menu">
          <div className="acct-head">
            <span className="acct-avatar lg">{user.avatarEmoji}</span>
            <div className="acct-info">
              <div className="acct-info-name">{user.name}</div>
              <div className="acct-info-email">{user.email}</div>
            </div>
          </div>
          <Link href="/profile" className="acct-item" onClick={() => setOpen(false)}>
            👤 Профиль
          </Link>
          <Link href="/settings" className="acct-item" onClick={() => setOpen(false)}>
            ⚙️ Настройки
          </Link>
          <div className="acct-sep" />
          <button className="acct-item danger" onClick={onLogout}>
            ⎋ Выйти
          </button>
        </div>
      )}
    </div>
  );
}
