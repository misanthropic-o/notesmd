-- ============================================================================
-- notes.md — схема базы данных (PostgreSQL)
-- Запуск:  psql "$DATABASE_URL" -f migrations/001_init.sql
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;            -- быстрый ILIKE-поиск
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Пользователи (минимально, для формы входа/регистрации) -------------------
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Страницы (заметки в формате Markdown) ------------------------------------
CREATE TABLE IF NOT EXISTS pages (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title       TEXT NOT NULL DEFAULT 'Без названия',
  emoji       TEXT NOT NULL DEFAULT '📄',
  body        TEXT NOT NULL DEFAULT '',          -- исходный Markdown
  tags        TEXT[] NOT NULL DEFAULT '{}',
  word_count  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Индексы для поиска и фильтрации/сортировки (F1, F9) -----------------------
CREATE INDEX IF NOT EXISTS idx_pages_updated_at ON pages (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pages_title_trgm ON pages USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_pages_body_trgm  ON pages USING gin (body gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_pages_tags       ON pages USING gin (tags);

-- Триггер: автоматически обновлять updated_at и word_count ------------------
CREATE OR REPLACE FUNCTION pages_touch() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  NEW.word_count := array_length(regexp_split_to_array(trim(NEW.body), '\s+'), 1);
  IF NEW.word_count IS NULL THEN NEW.word_count := 0; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pages_touch ON pages;
CREATE TRIGGER trg_pages_touch
  BEFORE INSERT OR UPDATE ON pages
  FOR EACH ROW EXECUTE FUNCTION pages_touch();
