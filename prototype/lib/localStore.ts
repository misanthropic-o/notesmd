// Локальное хранилище — резервный режим, когда бэкенд недоступен (например,
// на учебных компьютерах без Go/Node-сервера). Полностью повторяет surface
// удалённого API, но всё живёт в localStorage браузера. Markdown рендерится
// на клиенте через markdown-it (html:false — безопасно, как goldmark).
import MarkdownIt from "markdown-it";
import taskLists from "markdown-it-task-lists";

import { getToken, setToken } from "./token";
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

const md = new MarkdownIt({ html: false, linkify: true, breaks: true }).use(taskLists);

const K_PAGES = "notesmd:local:pages";
const K_USERS = "notesmd:local:users";
const K_SESS = "notesmd:local:sessions";

interface StoredUser extends User {
  passwordHash: string;
}
type Sessions = Record<string, { userId: string; expiresAt: number }>;

// ---- низкоуровневое чтение/запись --------------------------------------
function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  if (typeof window !== "undefined") localStorage.setItem(key, JSON.stringify(v));
}

const wordCount = (s: string) => (String(s || "").trim().match(/\S+/g) || []).length;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const nowISO = () => new Date().toISOString();

// ---- демо-данные при первом запуске ------------------------------------
function pages(): Page[] {
  let list = read<Page[] | null>(K_PAGES, null);
  if (!list) {
    const now = Date.now();
    const mk = (title: string, emoji: string, body: string, tags: string[], agoH: number): Page => ({
      id: uuid(), title, emoji, body, tags, wordCount: wordCount(body), authorId: null,
      createdAt: new Date(now - agoH * 3600e3).toISOString(),
      updatedAt: new Date(now - agoH * 3600e3).toISOString(),
    });
    list = [
      mk("Проект «Атлас»", "🗺️", "## Обзор\n\n«Атлас» — рабочее пространство.\n\n## Задачи\n\n- [x] Выбрать стек\n- [ ] Поиск\n- [ ] Офлайн\n\n> 💡 Это локальный режим: данные хранятся в этом браузере.", ["работа"], 0),
      mk("Случайные идеи", "💡", "- Тёмная тема\n- Горячие клавиши\n- Экспорт", ["идеи"], 26),
      mk("Цели на 3 кв.", "🎯", "## Q3\n\n- Запустить бету\n- 1000 пользователей", ["работа"], 72),
      mk("Журнал экспериментов", "🧪", "### Эксперимент 1\nГипотеза про пагинацию.", ["работа", "идеи"], 120),
      mk("Список для чтения", "📚", "- *DDIA*\n- *The Go Programming Language*", ["дневник"], 192),
      mk("Архив: старое", "🗄️", "Устаревший документ.", ["архив"], 480),
      mk("Идеи для маркетинга", "📣", "- Лендинг\n- Демо-видео", ["идеи"], 288),
      mk("Ретроспектива", "🔁", "Что улучшить в следующем спринте.", ["работа"], 336),
    ];
    write(K_PAGES, list);
  }
  return list;
}
const savePages = (list: Page[]) => write(K_PAGES, list);
const users = () => read<StoredUser[]>(K_USERS, []);
const saveUsers = (list: StoredUser[]) => write(K_USERS, list);
const sessions = () => read<Sessions>(K_SESS, {});
const saveSessions = (s: Sessions) => write(K_SESS, s);

const publicUser = (u: StoredUser): User => ({
  id: u.id, email: u.email, name: u.name, bio: u.bio, avatarEmoji: u.avatarEmoji, createdAt: u.createdAt,
});

function currentUser(): StoredUser | null {
  const token = getToken();
  if (!token) return null;
  const sess = sessions()[token];
  if (!sess || sess.expiresAt < Date.now()) return null;
  return users().find((u) => u.id === sess.userId) || null;
}
function requireUser(): StoredUser {
  const u = currentUser();
  if (!u) throw new ApiError(401, "Требуется вход в аккаунт");
  return u;
}

// ---- хэш пароля (SHA-256, не bcrypt — но без хранения открытого текста) -
async function hash(pw: string): Promise<string> {
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode("notesmd:" + pw));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return "plain:" + pw; // крайний случай (нет SubtleCrypto)
}

// ---- валидация (зеркало lib/validation + сервера) ----------------------
const reSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const vEmail = (v: string) => (reEmail.test(String(v || "").trim()) ? "" : "Введите корректный e-mail, например you@example.com.");
const vPassword = (v: string) => (String(v || "").length < 8 ? "Минимум 8 символов." : !/[0-9]/.test(v) ? "Пароль должен содержать хотя бы одну цифру." : "");
const vTitle = (v: string) => (!String(v || "").trim() ? "Название не может быть пустым." : "");

const pageView = (p: Page): PageView => ({ page: p, html: md.render(p.body || "") });
const safeName = (s: string) => (String(s || "").trim() || "untitled").replace(/[\/\\:*?"<>| ]+/g, "-");

// ============================== API surface =============================
export const localStore = {
  async health() {
    return { ok: true };
  },

  async tags() {
    return { tags: [...new Set(pages().flatMap((p) => p.tags))].sort() };
  },

  async listPages(q: ListQuery = {}): Promise<ListResult> {
    let items = pages().slice();
    const search = (q.search || "").trim().toLowerCase();
    if (search) items = items.filter((p) => p.title.toLowerCase().includes(search) || p.body.toLowerCase().includes(search));
    if ((q.tag || "").trim()) items = items.filter((p) => p.tags.includes(q.tag!.trim()));
    if (q.sort === "title") items.sort((a, b) => a.title.localeCompare(b.title, "ru"));
    else if (q.sort === "created") items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const limit = Math.min(100, Math.max(1, q.limit ?? 6));
    const page = Math.max(1, q.page ?? 1);
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    return { items: items.slice(start, start + limit), total, page, limit, totalPages };
  },

  async getPage(id: string): Promise<PageView> {
    const p = pages().find((x) => x.id === id);
    if (!p) throw new ApiError(404, "Страница не найдена");
    return pageView(p);
  },

  async createPage(body: Partial<Page>): Promise<PageView> {
    const u = requireUser();
    const title = (body.title || "Без названия").trim() || "Без названия";
    const msg = vTitle(title);
    if (msg) throw new ValidationError({ title: msg });
    const p: Page = {
      id: uuid(), title, emoji: (body.emoji || "📄").trim() || "📄",
      body: body.body || "", tags: body.tags || [], wordCount: wordCount(body.body || ""),
      authorId: u.id, createdAt: nowISO(), updatedAt: nowISO(),
    };
    const list = pages();
    list.push(p);
    savePages(list);
    return pageView(p);
  },

  async updatePage(id: string, body: Partial<Page>): Promise<PageView> {
    requireUser();
    const list = pages();
    const p = list.find((x) => x.id === id);
    if (!p) throw new ApiError(404, "Страница не найдена");
    const title = (body.title ?? p.title).trim();
    const msg = vTitle(title);
    if (msg) throw new ValidationError({ title: msg });
    p.title = title;
    p.emoji = (body.emoji ?? p.emoji).trim() || "📄";
    p.body = body.body ?? p.body;
    p.tags = body.tags ?? p.tags;
    p.wordCount = wordCount(p.body);
    p.updatedAt = nowISO();
    savePages(list);
    return pageView(p);
  },

  async deletePage(id: string): Promise<void> {
    requireUser();
    savePages(pages().filter((p) => p.id !== id));
  },

  // ---- auth ----
  async register(body: { name: string; email: string; password: string }): Promise<AuthResult> {
    const errors: Record<string, string> = {};
    if (!body.name?.trim()) errors.name = "Укажите имя.";
    const em = vEmail(body.email); if (em) errors.email = em;
    const pm = vPassword(body.password); if (pm) errors.password = pm;
    if (Object.keys(errors).length) throw new ValidationError(errors);
    const email = body.email.toLowerCase().trim();
    const list = users();
    if (list.some((u) => u.email === email)) throw new ValidationError({ email: "Этот e-mail уже зарегистрирован." });
    const u: StoredUser = {
      id: uuid(), email, name: body.name.trim(), bio: "", avatarEmoji: "🙂",
      passwordHash: await hash(body.password), createdAt: nowISO(),
    };
    list.push(u);
    saveUsers(list);
    return issue(u);
  },

  async login(body: { email: string; password: string }): Promise<AuthResult> {
    const u = users().find((x) => x.email === (body.email || "").toLowerCase().trim());
    if (!u || u.passwordHash !== (await hash(body.password || ""))) throw new ApiError(401, "Неверный e-mail или пароль");
    return issue(u);
  },

  async logout(): Promise<void> {
    const token = getToken();
    if (token) {
      const s = sessions();
      delete s[token];
      saveSessions(s);
    }
  },

  async me(): Promise<MeResult> {
    const u = requireUser();
    const authored = pages().filter((p) => p.authorId === u.id).length;
    return { user: publicUser(u), stats: { authored, workspace: pages().length } };
  },

  async updateProfile(body: { name: string; bio: string; avatarEmoji: string }): Promise<{ user: User }> {
    const u = requireUser();
    if (!body.name?.trim()) throw new ValidationError({ name: "Имя не может быть пустым." });
    const list = users();
    const stored = list.find((x) => x.id === u.id)!;
    stored.name = body.name.trim();
    stored.bio = body.bio || "";
    stored.avatarEmoji = (body.avatarEmoji || "").trim() || "🙂";
    saveUsers(list);
    return { user: publicUser(stored) };
  },

  async validateWorkspace(body: { name: string; slug: string; email: string }) {
    const errors: Record<string, string> = {};
    const n = body.name.trim().length;
    if (n < 3) errors.name = "Минимум 3 символа.";
    else if (n > 50) errors.name = "Максимум 50 символов.";
    if (!reSlug.test(body.slug)) errors.slug = "Только строчные латинские буквы, цифры и дефисы. Без пробелов и символов.";
    if (body.email) { const e = vEmail(body.email); if (e) errors.email = e; }
    return { ok: Object.keys(errors).length === 0, errors };
  },

  // ---- F6: экспорт (генерируем файл прямо в браузере) ----
  async exportPage(id: string, format: "md" | "html" | "json"): Promise<ExportFile> {
    const p = pages().find((x) => x.id === id);
    if (!p) throw new ApiError(404, "Страница не найдена");
    const name = safeName(p.title);
    if (format === "html") {
      const doc = `<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>${p.title}</title></head><body><h1>${p.title}</h1>${md.render(p.body)}</body></html>`;
      return { blob: new Blob([doc], { type: "text/html" }), filename: name + ".html" };
    }
    if (format === "json") {
      return { blob: new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }), filename: name + ".json" };
    }
    return { blob: new Blob([`# ${p.title}\n\n${p.body}\n`], { type: "text/markdown" }), filename: name + ".md" };
  },

  async exportAll(): Promise<ExportFile> {
    return {
      blob: new Blob([JSON.stringify(pages(), null, 2)], { type: "application/json" }),
      filename: "notes-md-backup.json",
    };
  },
};

function issue(u: StoredUser): AuthResult {
  const token = (crypto.randomUUID?.() || String(Math.random())).replace(/-/g, "");
  const s = sessions();
  s[token] = { userId: u.id, expiresAt: Date.now() + 30 * 24 * 3600e3 };
  saveSessions(s);
  setToken(token);
  return { token, user: publicUser(u) };
}
