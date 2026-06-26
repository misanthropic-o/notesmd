"use client";

// Глобальное состояние авторизации: текущий пользователь, вход/регистрация,
// выход, обновление профиля. Токен хранится в localStorage (lib/api).
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, clearToken, getToken, setToken, User } from "@/lib/api";

interface Stats {
  authored: number;
  workspace: number;
}

interface AuthContextValue {
  user: User | null;
  stats: Stats | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  applyUser: (u: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setStats(null);
      setLoading(false);
      return;
    }
    try {
      const { user, stats } = await api.me();
      setUser(user);
      setStats(stats);
    } catch {
      // Невалидный/просроченный токен — выходим тихо.
      clearToken();
      setUser(null);
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const { token, user } = await api.login({ email, password });
    setToken(token);
    setUser(user);
    await refresh();
  }, [refresh]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const { token, user } = await api.register({ name, email, password });
    setToken(token);
    setUser(user);
    await refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {}
    clearToken();
    setUser(null);
    setStats(null);
  }, []);

  const applyUser = useCallback((u: User) => setUser(u), []);

  return (
    <AuthContext.Provider value={{ user, stats, loading, login, register, logout, refresh, applyUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth должен использоваться внутри <AuthProvider>");
  return ctx;
}
