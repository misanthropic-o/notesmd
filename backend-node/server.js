/* ============================================================================
 * notes.md — Node-only fallback backend.
 * Зеркалит Go-API (те же маршруты и форматы ответов), но без Go/Docker/Postgres:
 *   - хранение: JSON-файл (data.json рядом со скриптом)
 *   - markdown: markdown-it (html:false — безопасно, как goldmark)
 *   - пароли: bcryptjs (чистый JS, без нативной сборки)
 *
 * Запуск:  npm install && node server.js   (порт 8080, можно PORT=...)
 * ==========================================================================*/
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const MarkdownIt = require("markdown-it");
const taskLists = require("markdown-it-task-lists");
const bcrypt = require("bcryptjs");

const PORT = process.env.PORT || 8080;
const DATA_FILE = path.join(__dirname, "data.json");
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 дней

// ---- markdown ----------------------------------------------------------
const md = new MarkdownIt({ html: false, linkify: true, breaks: true }).use(taskLists);
const toHTML = (src) => md.render(src || "");
const wordCount = (src) => (String(src || "").trim().match(/\S+/g) || []).length;

// ---- хранилище (JSON-файл) ---------------------------------------------
let db = { pages: [], users: [], sessions: {} };

function load() {
  try {
    db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    db.pages = db.pages || [];
    db.users = db.users || [];
    db.sessions = db.sessions || {};
  } catch {
    db = seed();
    save();
  }
}
function save() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

function seed() {
  const now = Date.now();
  const mk = (title, emoji, body, tags, agoH) => ({
    id: crypto.randomUUID(),
    title, emoji, body, tags,
    wordCount: wordCount(body),
    authorId: null,
    createdAt: new Date(now - agoH * 3600e3).toISOString(),
    updatedAt: new Date(now - agoH * 3600e3).toISOString(),
  });
  return {
    pages: [
      mk("Проект «Атлас»", "🗺️", "## Обзор\n\n«Атлас» — рабочее пространство для нового приложения заметок.\n\n## Задачи\n\n- [x] Выбрать стек\n- [ ] Подключить поиск\n- [ ] Офлайн-режим\n\n> 💡 Это резервный Node-бэкенд.", ["работа"], 0),
      mk("Случайные идеи", "💡", "- Тёмная тема\n- Горячие клавиши\n- Экспорт в PDF", ["идеи"], 26),
      mk("Цели на 3 кв.", "🎯", "## Q3\n\n- Запустить бету\n- 1000 пользователей", ["работа"], 72),
      mk("Журнал экспериментов", "🧪", "### Эксперимент 1\nГипотеза про пагинацию.", ["работа", "идеи"], 120),
      mk("Список для чтения", "📚", "- *DDIA*\n- *The Go Programming Language*", ["дневник"], 192),
      mk("Архив: старое", "🗄️", "Устаревший документ.", ["архив"], 480),
      mk("Идеи для маркетинга", "📣", "- Лендинг\n- Демо-видео", ["идеи"], 288),
      mk("Ретроспектива", "🔁", "Что улучшить в следующем спринте.", ["работа"], 336),
    ],
    users: [],
    sessions: {},
  };
}

// ---- валидация (зеркало internal/validate) -----------------------------
const reSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const V = {
  title: (v) => (!String(v || "").trim() ? "Название не может быть пустым." : [...String(v)].length > 200 ? "Слишком длинное название (макс. 200)." : ""),
  workspaceName: (v) => { const n = String(v || "").trim().length; return n < 3 ? "Минимум 3 символа." : n > 50 ? "Максимум 50 символов." : ""; },
  slug: (v) => (reSlug.test(v) ? "" : "Только строчные латинские буквы, цифры и дефисы. Без пробелов и символов."),
  email: (v) => (reEmail.test(String(v || "").trim()) ? "" : "Введите корректный e-mail, например you@example.com."),
  password: (v) => (String(v || "").length < 8 ? "Минимум 8 символов." : !/[0-9]/.test(v) ? "Пароль должен содержать хотя бы одну цифру." : ""),
};

// ---- приложение --------------------------------------------------------
load();
const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(cors({ origin: true, credentials: true })); // отражает любой origin (auth на bearer-токенах)

// мягкая аутентификация
function userFromReq(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return null;
  const token = h.slice(7).trim();
  const sess = db.sessions[token];
  if (!sess || sess.expiresAt < Date.now()) return null;
  return db.users.find((u) => u.id === sess.userId) || null;
}
const publicUser = (u) => u && { id: u.id, email: u.email, name: u.name, bio: u.bio, avatarEmoji: u.avatarEmoji, createdAt: u.createdAt };
function requireAuth(req, res, next) {
  const u = userFromReq(req);
  if (!u) return res.status(401).json({ error: "Требуется вход в аккаунт" });
  req.user = u;
  next();
}
const pageView = (p) => ({ page: p, html: toHTML(p.body) });

// ---- health / tags -----------------------------------------------------
app.get("/api/health", (req, res) => res.json({ ok: true, mode: "node", time: new Date().toISOString() }));
app.get("/api/tags", (req, res) => {
  const tags = [...new Set(db.pages.flatMap((p) => p.tags))].sort();
  res.json({ tags });
});

// ---- auth --------------------------------------------------------------
function issue(res, user) {
  const token = crypto.randomBytes(32).toString("hex");
  db.sessions[token] = { userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS };
  save();
  res.json({ token, user: publicUser(user) });
}

app.post("/api/auth/register", (req, res) => {
  const { name, email, password } = req.body || {};
  const errors = {};
  if (!String(name || "").trim()) errors.name = "Укажите имя.";
  const em = V.email(email); if (em) errors.email = em;
  const pm = V.password(password); if (pm) errors.password = pm;
  if (Object.keys(errors).length) return res.status(422).json({ errors });
  const emailLc = String(email).toLowerCase().trim();
  if (db.users.some((u) => u.email === emailLc)) return res.status(409).json({ errors: { email: "Этот e-mail уже зарегистрирован." } });
  const user = {
    id: crypto.randomUUID(), email: emailLc, name: String(name).trim(),
    bio: "", avatarEmoji: "🙂", passwordHash: bcrypt.hashSync(password, 10),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user); save();
  issue(res, user);
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = db.users.find((u) => u.email === String(email || "").toLowerCase().trim());
  if (!user || !bcrypt.compareSync(String(password || ""), user.passwordHash))
    return res.status(401).json({ error: "Неверный e-mail или пароль" });
  issue(res, user);
});

app.post("/api/auth/logout", (req, res) => {
  const h = req.headers.authorization || "";
  if (h.startsWith("Bearer ")) { delete db.sessions[h.slice(7).trim()]; save(); }
  res.status(204).end();
});

app.get("/api/auth/me", (req, res) => {
  const u = userFromReq(req);
  if (!u) return res.status(401).json({ error: "Не авторизован" });
  const authored = db.pages.filter((p) => p.authorId === u.id).length;
  res.json({ user: publicUser(u), stats: { authored, workspace: db.pages.length } });
});

app.put("/api/auth/profile", requireAuth, (req, res) => {
  const { name, bio, avatarEmoji } = req.body || {};
  if (!String(name || "").trim()) return res.status(422).json({ errors: { name: "Имя не может быть пустым." } });
  req.user.name = String(name).trim();
  req.user.bio = String(bio || "");
  req.user.avatarEmoji = String(avatarEmoji || "").trim() || "🙂";
  save();
  res.json({ user: publicUser(req.user) });
});

// ---- pages: список с поиском/фильтром/сортировкой/пагинацией ------------
app.get("/api/pages", (req, res) => {
  let { search = "", tag = "", sort = "updated", page = "1", limit = "6" } = req.query;
  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 6));
  let items = db.pages.slice();

  const q = String(search).trim().toLowerCase();
  if (q) items = items.filter((p) => p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q));
  if (String(tag).trim()) items = items.filter((p) => p.tags.includes(String(tag).trim()));

  if (sort === "title") items.sort((a, b) => a.title.localeCompare(b.title, "ru"));
  else if (sort === "created") items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  else items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  res.json({ items: items.slice(start, start + limit), total, page, limit, totalPages });
});

app.get("/api/pages/:id", (req, res) => {
  const p = db.pages.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: "Страница не найдена" });
  res.json(pageView(p));
});

app.post("/api/pages", requireAuth, (req, res) => {
  let { title = "Без названия", emoji = "📄", body = "", tags = [] } = req.body || {};
  title = String(title).trim() || "Без названия";
  const msg = V.title(title);
  if (msg) return res.status(422).json({ errors: { title: msg } });
  const p = {
    id: crypto.randomUUID(), title, emoji: String(emoji).trim() || "📄",
    body: String(body), tags: Array.isArray(tags) ? tags : [], wordCount: wordCount(body),
    authorId: req.user.id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  db.pages.push(p); save();
  res.status(201).json(pageView(p));
});

app.put("/api/pages/:id", requireAuth, (req, res) => {
  const p = db.pages.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: "Страница не найдена" });
  const { title = p.title, emoji = p.emoji, body = p.body, tags = p.tags } = req.body || {};
  const msg = V.title(title);
  if (msg) return res.status(422).json({ errors: { title: msg } });
  p.title = String(title).trim();
  p.emoji = String(emoji).trim() || "📄";
  p.body = String(body);
  p.tags = Array.isArray(tags) ? tags : [];
  p.wordCount = wordCount(p.body);
  p.updatedAt = new Date().toISOString();
  save();
  res.json(pageView(p));
});

app.delete("/api/pages/:id", requireAuth, (req, res) => {
  const i = db.pages.findIndex((x) => x.id === req.params.id);
  if (i >= 0) { db.pages.splice(i, 1); save(); }
  res.status(204).end();
});

// ---- F6: экспорт -------------------------------------------------------
const fileName = (s) => (String(s || "").trim() || "untitled").replace(/[\/\\:*?"<>| ]+/g, "-");
function attach(res, name, type) {
  res.setHeader("Content-Type", type);
  res.setHeader("Content-Disposition", `attachment; filename="document"; filename*=UTF-8''${encodeURIComponent(name)}`);
}
app.get("/api/pages/:id/export", (req, res) => {
  const p = db.pages.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: "Страница не найдена" });
  const fmt = req.query.format || "md";
  const name = fileName(p.title);
  if (fmt === "html") {
    attach(res, name + ".html", "text/html; charset=utf-8");
    return res.send(`<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>${p.title}</title></head><body><h1>${p.title}</h1>${toHTML(p.body)}</body></html>`);
  }
  if (fmt === "json") {
    attach(res, name + ".json", "application/json; charset=utf-8");
    return res.send(JSON.stringify(p, null, 2));
  }
  attach(res, name + ".md", "text/markdown; charset=utf-8");
  res.send(`# ${p.title}\n\n${p.body}\n`);
});

app.get("/api/export", (req, res) => {
  attach(res, "notes-md-backup.json", "application/json; charset=utf-8");
  res.send(JSON.stringify(db.pages, null, 2));
});

// ---- F2: серверная валидация формы пространства ------------------------
app.post("/api/validate/workspace", (req, res) => {
  const { name, slug, email } = req.body || {};
  const errors = {};
  const n = V.workspaceName(name); if (n) errors.name = n;
  const s = V.slug(slug); if (s) errors.slug = s;
  if (email) { const e = V.email(email); if (e) errors.email = e; }
  res.json({ ok: Object.keys(errors).length === 0, errors });
});

app.listen(PORT, () => console.log(`notes.md Node-бэкенд слушает :${PORT} (хранилище: ${DATA_FILE})`));
