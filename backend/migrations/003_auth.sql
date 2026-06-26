-- ============================================================================
-- notes.md — авторизация и профили (идемпотентно; можно применять на живой БД)
--   psql "$DATABASE_URL" -f migrations/003_auth.sql
-- ============================================================================

-- Профиль пользователя -----------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio          TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_emoji TEXT NOT NULL DEFAULT '🙂';

-- Сессии (opaque bearer-токен) --------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);

-- Автор страницы (общее пространство, но видно, кто создал) ----------------
ALTER TABLE pages ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_pages_author ON pages (author_id);
