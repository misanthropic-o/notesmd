# notes.md — Markdown-заметки

Полноценное приложение заметок в стиле Notion/Obsidian. Выросло из статичного
дизайн-макета (`design-mockup/`) в работающий full-stack-проект.

## Стек

| Слой | Технология |
|------|------------|
| Фронтенд | **Next.js 14** (App Router) + **React** + TypeScript |
| Бэкенд | **Go** (chi router) |
| База данных | **PostgreSQL** (pgx, trigram-индексы для поиска) |
| Обработка Markdown | **goldmark** — рендер Markdown → безопасный HTML (GFM) |
| Новая библиотека | **react-hot-toast** — глобальные уведомления |

## Реализованные требования

| # | Требование | Где реализовано |
|---|------------|-----------------|
| F1 | Поиск и фильтрация | `app/pages/PagesView.tsx` + `GET /api/pages` (ILIKE по названию/тексту, фильтр по тегу, сортировка) |
| F2 | Кастомная валидация | `lib/validation.ts` (клиент) + `internal/validate` (сервер) — auth, настройки, заголовок |
| F3 | Новая библиотека | `react-hot-toast` (уведомления), `goldmark` (markdown) |
| F4 | Проверка активности | `lib/hooks/useIdleTimer.ts` — индикатор «Простой/Активность» в шапке |
| F5 | Модалка с обратным отсчётом | `components/IdleModal.tsx` — появляется после простоя, авто-выход |
| F6 | Выгрузка документов | `components/ExportMenu.tsx` + `GET /api/pages/{id}/export` (md/html/json) и `GET /api/export` (ZIP) |
| F7 | Сохранение позиции скролла | `lib/hooks/useScrollRestore.ts` — `scrollTop` по ключу страницы |
| F8 | Оповещение о потере связи | `components/NetBanner.tsx` + `lib/hooks/useOnlineStatus.ts` (события + пинг `/api/health`) |
| F9 | Пагинация | `app/pages/PagesView.tsx` + LIMIT/OFFSET на сервере |
| F10 | Страница с ошибкой | `app/not-found.tsx` (404) + `app/error.tsx` (500/исключения) |
| F11 | Таймер (не сбрасывается при обновлении) | `lib/hooks/usePersistentTimer.ts` — старт сессии в `localStorage` |

## Структура

```
backend/                 Go API
  main.go                точка входа, роутер, CORS
  internal/
    api/        HTTP-хендлеры, экспорт (F6)
    store/      запросы к PostgreSQL (F1, F9)
    markdown/   обёртка над goldmark
    validate/   серверная валидация (F2)
  migrations/   001_init.sql (схема), 002_seed.sql (демо-данные)
frontend/                Next.js
  app/          страницы (/, /pages, /settings, /auth, ошибки)
  components/   AppShell, Sidebar, NetBanner, IdleModal, ExportMenu
  lib/          api-клиент, валидация, хуки (F4/F5/F7/F8/F11)
design-mockup/  исходный статичный макет (для справки)
```

## Запуск

### 1. База данных

```bash
docker compose up -d        # PostgreSQL + автоприменение миграций и сида
```

Без Docker:

```bash
createdb notesmd
psql "postgres://postgres:postgres@localhost:5432/notesmd" -f backend/migrations/001_init.sql
psql "postgres://postgres:postgres@localhost:5432/notesmd" -f backend/migrations/002_seed.sql
```

### 2. Бэкенд (нужен Go 1.22+)

```bash
cd backend
copy .env.example .env        # при необходимости поправьте DATABASE_URL
go mod tidy                   # скачает зависимости и создаст go.sum
go run .                      # слушает :8080
```

### 3. Фронтенд (нужен Node 18+)

```bash
cd frontend
copy .env.local.example .env.local
npm install
npm run dev                   # http://localhost:3000
```

Откройте <http://localhost:3000>.

## API (кратко)

| Метод | Путь | Назначение |
|-------|------|------------|
| GET | `/api/health` | проверка живости (F8) |
| GET | `/api/pages?search=&tag=&sort=&page=&limit=` | список (F1, F9) |
| GET | `/api/pages/{id}` | страница + отрендеренный HTML |
| POST/PUT/DELETE | `/api/pages[/{id}]` | CRUD |
| GET | `/api/pages/{id}/export?format=md\|html\|json` | экспорт документа (F6) |
| GET | `/api/export` | ZIP-бэкап всего пространства (F6) |
| GET | `/api/tags` | список тегов для фильтра (F1) |
| POST | `/api/validate/workspace` | серверная валидация формы (F2) |
