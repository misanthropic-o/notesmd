// F4 — Проверка активности (сайт реагирует на бездействие пользователя).
// F5 — Когда пользователь долго неактивен, запускается обратный отсчёт;
//      по его истечении вызывается onTimeout (например, выход из сессии).
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "wheel"];

export interface IdleOptions {
  idleAfterMs: number; // сколько бездействия до показа модалки
  countdownMs: number; // длительность обратного отсчёта в модалке
  onTimeout?: () => void; // что сделать, если пользователь не ответил
}

export function useIdleTimer({ idleAfterMs, countdownMs, onTimeout }: IdleOptions) {
  const [isIdle, setIsIdle] = useState(false); // индикатор "Простой" в шапке (F4)
  const [showModal, setShowModal] = useState(false); // модалка обратного отсчёта (F5)
  const [remaining, setRemaining] = useState(Math.ceil(countdownMs / 1000));

  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const countdownTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const deadline = useRef(0);

  const clearCountdown = () => {
    if (countdownTimer.current) clearInterval(countdownTimer.current);
    countdownTimer.current = undefined;
  };

  const startCountdown = useCallback(() => {
    setShowModal(true);
    deadline.current = Date.now() + countdownMs;
    setRemaining(Math.ceil(countdownMs / 1000));
    clearCountdown();
    countdownTimer.current = setInterval(() => {
      const left = Math.max(0, deadline.current - Date.now());
      setRemaining(Math.ceil(left / 1000));
      if (left <= 0) {
        clearCountdown();
        setShowModal(false);
        setIsIdle(false);
        onTimeout?.();
      }
    }, 250);
  }, [countdownMs, onTimeout]);

  // Сброс при любой активности — но НЕ пока открыта модалка
  // (там пользователь должен явно нажать кнопку).
  const reset = useCallback(() => {
    if (showModal) return;
    setIsIdle(false);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      setIsIdle(true);
      startCountdown();
    }, idleAfterMs);
  }, [idleAfterMs, showModal, startCountdown]);

  // Пользователь нажал "Я на месте"
  const stayActive = useCallback(() => {
    clearCountdown();
    setShowModal(false);
    setIsIdle(false);
    reset();
  }, [reset]);

  useEffect(() => {
    reset();
    const handler = () => reset();
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, handler, { passive: true }));
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, handler));
      if (idleTimer.current) clearTimeout(idleTimer.current);
      clearCountdown();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reset]);

  return { isIdle, showModal, remaining, stayActive };
}
