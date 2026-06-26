"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

import Sidebar from "./Sidebar";
import NetBanner from "./NetBanner";
import IdleModal from "./IdleModal";
import AccountMenu from "./AccountMenu";
import ModeBadge from "./ModeBadge";
import ThemeToggle from "./ThemeToggle";
import { useAuth } from "./AuthProvider";
import { subscribeMode } from "@/lib/api";
import { usePersistentTimer } from "@/lib/hooks/usePersistentTimer";
import { useOnlineStatus } from "@/lib/hooks/useOnlineStatus";
import { useIdleTimer } from "@/lib/hooks/useIdleTimer";
import { useLocalSetting } from "@/lib/hooks/useLocalSetting";

export const IDLE_MIN_KEY = "notesmd:idle-min";
const COUNTDOWN_MS = 30_000; // 30 c на ответ

// Каркас приложения: общая боковая панель + шапка + глобальные фичи
// (F4 активность, F5 модалка, F8 связь, F11 таймер).
export default function AppShell({
  children,
  breadcrumb,
  activeId,
  headerExtra,
}: {
  children: ReactNode;
  breadcrumb: ReactNode;
  activeId?: string;
  headerExtra?: ReactNode;
}) {
  const router = useRouter();
  const { logout } = useAuth();
  const [navOpen, setNavOpen] = useState(false);

  // Один раз сообщаем, что включился локальный режим (бэкенд недоступен).
  useEffect(() => {
    return subscribeMode((m) => {
      if (m === "local") toast("💾 Бэкенд недоступен — включён локальный режим (данные в этом браузере)", { duration: 5000 });
    });
  }, []);

  // F11 — таймер сессии
  const { elapsed } = usePersistentTimer();

  // F8 — статус связи
  const { online, wasOffline, retry, dismissReconnected } = useOnlineStatus();
  const prevOnline = useRef(true);
  useEffect(() => {
    if (prevOnline.current && !online) toast.error("Связь потеряна");
    if (!prevOnline.current && online) toast.success("Связь восстановлена");
    prevOnline.current = online;
  }, [online]);

  // F4 + F5 — простой и модалка обратного отсчёта.
  // Тайм-аут настраивается в /settings и применяется здесь сразу.
  const [idleMin] = useLocalSetting<number>(IDLE_MIN_KEY, 1);
  const idleAfterMs = Math.max(15, idleMin * 60) * 1000; // не меньше 15 c
  const { isIdle, showModal, remaining, stayActive } = useIdleTimer({
    idleAfterMs,
    countdownMs: COUNTDOWN_MS,
    onTimeout: () => {
      toast("Сессия завершена из-за бездействия");
      void logout();
      router.push("/auth");
    },
  });

  return (
    <>
      <NetBanner
        online={online}
        wasOffline={wasOffline}
        onRetry={() => {
          toast.promise(retry(), {
            loading: "Проверяем соединение…",
            success: "Готово",
            error: "Сервер всё ещё недоступен",
          });
        }}
        onDismissReconnected={dismissReconnected}
      />

      <div className={"app" + (navOpen ? " nav-open" : "")}>
        <Sidebar activeId={activeId} />

        <main className="main">
          <header className="topbar">
            <button className="menu-toggle" aria-label="Меню" onClick={() => setNavOpen((v) => !v)}>
              ☰
            </button>
            <div className="breadcrumb">{breadcrumb}</div>
            <div className="topbar-spacer" />

            {/* F4 — индикатор активности */}
            <div className={"activity-dot" + (isIdle ? " is-idle" : "")} title={isIdle ? "Простой" : "Вы активны"}>
              <span className="led" /> {isIdle ? "Простой" : "Активность"}
            </div>

            {/* F11 — таймер сессии */}
            <div className="session-timer" title="Время сессии — сохраняется при перезагрузке">
              <span className="label">Сессия</span> {elapsed}
            </div>

            {headerExtra}

            {/* Индикатор локального режима (когда бэкенд недоступен) */}
            <ModeBadge />

            {/* Переключатель темы */}
            <ThemeToggle />

            {/* Аккаунт: аватар, имя, меню (или «Войти») */}
            <AccountMenu />
          </header>

          {children}
        </main>

        <div className="nav-backdrop" onClick={() => setNavOpen(false)} />
      </div>

      {/* F5 — модалка обратного отсчёта */}
      <IdleModal
        open={showModal}
        remaining={remaining}
        total={Math.ceil(COUNTDOWN_MS / 1000)}
        onStay={stayActive}
        onLogout={() => {
          void logout();
          router.push("/auth");
        }}
      />
    </>
  );
}
