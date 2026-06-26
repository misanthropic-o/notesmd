// Фасад доступа к данным.
//   1) Пытается удалённый бэкенд (Go или Node) по HTTP.
//   2) Если бэкенд недоступен — прозрачно переключается на локальное
//      хранилище (localStorage), чтобы сайт работал без сервера вообще
//      (например, на учебном ПК без Go/Docker/Node-сервера).
// Все компоненты импортируют `api` отсюда и не знают, какой режим активен.
import { localStore } from "./localStore";
import {
  ApiError,
  AuthResult,
  ExportFile,
  ListQuery,
  ListResult,
  MeResult,
  Page,
  PageView,
  User,
  ValidationError,
} from "./types";
import { clearToken, getToken, setToken } from "./token";

const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

// Реэкспорт, чтобы существующие импорты `from "@/lib/api"` не ломались.
export { ApiError, ValidationError, getToken, setToken, clearToken };
export type { User, Page, ListResult, ListQuery, MeResult, AuthResult, ExportFile, PageView };

// ---- режим работы (remote | local) -------------------------------------
export type Mode = "unknown" | "remote" | "local";
let mode: Mode = "unknown";
const listeners = new Set<(m: Mode) => void>();

export function getMode(): Mode {
  return mode;
}
export function subscribeMode(cb: (m: Mode) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function setMode(m: Mode) {
  if (mode === m) return;
  mode = m;
  listeners.forEach((cb) => cb(m));
}

// ---- удалённый запрос ----------------------------------------------------
async function remoteReq<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers: { ...headers, ...(init?.headers as object) } });
  } catch {
    throw new ApiError(0, "Нет соединения с сервером"); // сеть/сервер недоступны
  }
  if (!res.ok) {
    let msg = `Ошибка ${res.status}`;
    let fieldErrors: Record<string, string> | null = null;
    try {
      const data = await res.json();
      if (data.errors) fieldErrors = data.errors;
      msg = data.error || msg;
    } catch {}
    if (fieldErrors) throw new ValidationError(fieldErrors);
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// pick: удалённо, при недоступности — локально. Полевые/логические ошибки
// (ValidationError, 401/404 и т.п.) НЕ считаются недоступностью и пробрасываются.
async function pick<T>(remoteFn: () => Promise<T>, localFn: () => Promise<T>): Promise<T> {
  if (mode === "local") return localFn();
  try {
    const r = await remoteFn();
    setMode("remote");
    return r;
  } catch (e) {
    if (e instanceof ApiError && e.status === 0) {
      setMode("local");
      return localFn();
    }
    throw e;
  }
}

function listQS(q: ListQuery): string {
  const sp = new URLSearchParams();
  if (q.search) sp.set("search", q.search);
  if (q.tag) sp.set("tag", q.tag);
  if (q.sort) sp.set("sort", q.sort);
  sp.set("page", String(q.page ?? 1));
  sp.set("limit", String(q.limit ?? 6));
  return sp.toString();
}

// ---- экспорт: получить файл как Blob (работает в обоих режимах) ---------
function parseFilename(cd: string | null, fallback: string): string {
  if (!cd) return fallback;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (star) try { return decodeURIComponent(star[1]); } catch {}
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  return plain ? plain[1] : fallback;
}

async function remoteExport(path: string, fallbackName: string): Promise<ExportFile> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError(0, "Нет соединения с сервером");
  }
  if (!res.ok) throw new ApiError(res.status, `Ошибка ${res.status}`);
  const blob = await res.blob();
  return { blob, filename: parseFilename(res.headers.get("Content-Disposition"), fallbackName) };
}

export const api = {
  base: BASE,

  health: () => pick(() => remoteReq<{ ok: boolean }>("/api/health"), () => localStore.health()),
  tags: () => pick(() => remoteReq<{ tags: string[] }>("/api/tags"), () => localStore.tags()),

  // --- авторизация / профиль ---
  register: (body: { name: string; email: string; password: string }) =>
    pick(() => remoteReq<AuthResult>("/api/auth/register", { method: "POST", body: JSON.stringify(body) }), () => localStore.register(body)),
  login: (body: { email: string; password: string }) =>
    pick(() => remoteReq<AuthResult>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }), () => localStore.login(body)),
  logout: () => pick(() => remoteReq<void>("/api/auth/logout", { method: "POST" }), () => localStore.logout()),
  me: () => pick(() => remoteReq<MeResult>("/api/auth/me"), () => localStore.me()),
  updateProfile: (body: { name: string; bio: string; avatarEmoji: string }) =>
    pick(() => remoteReq<{ user: User }>("/api/auth/profile", { method: "PUT", body: JSON.stringify(body) }), () => localStore.updateProfile(body)),

  // --- страницы ---
  listPages: (q: ListQuery = {}) =>
    pick(() => remoteReq<ListResult>(`/api/pages?${listQS(q)}`), () => localStore.listPages(q)),
  getPage: (id: string) =>
    pick(() => remoteReq<PageView>(`/api/pages/${id}`), () => localStore.getPage(id)),
  createPage: (body: Partial<Page>) =>
    pick(() => remoteReq<PageView>("/api/pages", { method: "POST", body: JSON.stringify(body) }), () => localStore.createPage(body)),
  updatePage: (id: string, body: Partial<Page>) =>
    pick(() => remoteReq<PageView>(`/api/pages/${id}`, { method: "PUT", body: JSON.stringify(body) }), () => localStore.updatePage(id, body)),
  deletePage: (id: string) =>
    pick(() => remoteReq<void>(`/api/pages/${id}`, { method: "DELETE" }), () => localStore.deletePage(id)),

  validateWorkspace: (body: { name: string; slug: string; email: string }) =>
    pick(
      () => remoteReq<{ ok: boolean; errors: Record<string, string> }>("/api/validate/workspace", { method: "POST", body: JSON.stringify(body) }),
      () => localStore.validateWorkspace(body),
    ),

  // --- F6: экспорт (Blob — работает и без сервера) ---
  exportPage: (id: string, format: "md" | "html" | "json") =>
    pick(() => remoteExport(`/api/pages/${id}/export?format=${format}`, `page.${format}`), () => localStore.exportPage(id, format)),
  exportAll: () =>
    pick(() => remoteExport(`/api/export`, "notes-md-backup.zip"), () => localStore.exportAll()),
};

// Запустить скачивание файла в браузере.
export function downloadFile(file: ExportFile) {
  const url = URL.createObjectURL(file.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
