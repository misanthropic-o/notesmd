"use client";

import { useEffect, useState } from "react";
import { getMode, subscribeMode, Mode } from "@/lib/api";

// Текущий режим доступа к данным: remote (есть сервер) или local (localStorage).
export function useMode(): Mode {
  const [m, setM] = useState<Mode>(getMode());
  useEffect(() => {
    setM(getMode());
    return subscribeMode(setM);
  }, []);
  return m;
}
