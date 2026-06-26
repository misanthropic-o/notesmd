// Package store — доступ к PostgreSQL через pgx: запросы списка с поиском,
// фильтрацией, сортировкой и пагинацией (F1 + F9), а также CRUD по страницам.
package store

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct{ Pool *pgxpool.Pool }

func New(ctx context.Context, dsn string) (*Store, error) {
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return nil, err
	}
	if err := pool.Ping(ctx); err != nil {
		return nil, err
	}
	return &Store{Pool: pool}, nil
}

func (s *Store) Close() { s.Pool.Close() }

// Page — заметка.
type Page struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Emoji     string    `json:"emoji"`
	Body      string    `json:"body"`
	Tags      []string  `json:"tags"`
	WordCount int       `json:"wordCount"`
	AuthorID  *string   `json:"authorId,omitempty"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// ListParams — параметры поиска/фильтрации/сортировки/пагинации.
type ListParams struct {
	Search string // поиск по названию и тексту
	Tag    string // фильтр по тегу ("" = любой)
	Sort   string // updated | created | title
	Page   int    // с 1
	Limit  int
}

type ListResult struct {
	Items      []Page `json:"items"`
	Total      int    `json:"total"`
	Page       int    `json:"page"`
	Limit      int    `json:"limit"`
	TotalPages int    `json:"totalPages"`
}

// List возвращает страницы с учётом поиска, фильтра по тегу, сортировки и пагинации.
func (s *Store) List(ctx context.Context, p ListParams) (*ListResult, error) {
	if p.Page < 1 {
		p.Page = 1
	}
	if p.Limit < 1 || p.Limit > 100 {
		p.Limit = 6
	}

	where := []string{"TRUE"}
	args := []any{}
	add := func(cond string, val any) {
		args = append(args, val)
		where = append(where, fmt.Sprintf(cond, len(args)))
	}

	if q := strings.TrimSpace(p.Search); q != "" {
		add("(title ILIKE '%%' || $%d || '%%' OR body ILIKE '%%' || $%[1]d || '%%')", q)
	}
	if t := strings.TrimSpace(p.Tag); t != "" {
		add("$%d = ANY(tags)", t)
	}

	orderBy := "updated_at DESC"
	switch p.Sort {
	case "created":
		orderBy = "created_at DESC"
	case "title":
		orderBy = "title ASC"
	}

	whereSQL := strings.Join(where, " AND ")

	var total int
	if err := s.Pool.QueryRow(ctx,
		"SELECT count(*) FROM pages WHERE "+whereSQL, args...).Scan(&total); err != nil {
		return nil, err
	}

	offset := (p.Page - 1) * p.Limit
	listArgs := append(append([]any{}, args...), p.Limit, offset)
	sql := fmt.Sprintf(`
		SELECT id, title, emoji, body, tags, word_count, author_id, created_at, updated_at
		FROM pages WHERE %s ORDER BY %s LIMIT $%d OFFSET $%d`,
		whereSQL, orderBy, len(args)+1, len(args)+2)

	rows, err := s.Pool.Query(ctx, sql, listArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []Page{}
	for rows.Next() {
		var pg Page
		if err := rows.Scan(&pg.ID, &pg.Title, &pg.Emoji, &pg.Body, &pg.Tags,
			&pg.WordCount, &pg.AuthorID, &pg.CreatedAt, &pg.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, pg)
	}

	totalPages := (total + p.Limit - 1) / p.Limit
	if totalPages == 0 {
		totalPages = 1
	}
	return &ListResult{items, total, p.Page, p.Limit, totalPages}, rows.Err()
}

// Tags возвращает все уникальные теги (для панели фильтров).
func (s *Store) Tags(ctx context.Context) ([]string, error) {
	rows, err := s.Pool.Query(ctx,
		`SELECT DISTINCT unnest(tags) AS tag FROM pages ORDER BY tag`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tags := []string{}
	for rows.Next() {
		var t string
		if err := rows.Scan(&t); err != nil {
			return nil, err
		}
		tags = append(tags, t)
	}
	return tags, rows.Err()
}

func (s *Store) Get(ctx context.Context, id string) (*Page, error) {
	var pg Page
	err := s.Pool.QueryRow(ctx, `
		SELECT id, title, emoji, body, tags, word_count, author_id, created_at, updated_at
		FROM pages WHERE id = $1`, id).Scan(
		&pg.ID, &pg.Title, &pg.Emoji, &pg.Body, &pg.Tags,
		&pg.WordCount, &pg.AuthorID, &pg.CreatedAt, &pg.UpdatedAt)
	if err == pgx.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &pg, nil
}

func (s *Store) Create(ctx context.Context, p Page, authorID *string) (*Page, error) {
	var pg Page
	err := s.Pool.QueryRow(ctx, `
		INSERT INTO pages (title, emoji, body, tags, author_id)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, title, emoji, body, tags, word_count, author_id, created_at, updated_at`,
		p.Title, p.Emoji, p.Body, p.Tags, authorID).Scan(
		&pg.ID, &pg.Title, &pg.Emoji, &pg.Body, &pg.Tags,
		&pg.WordCount, &pg.AuthorID, &pg.CreatedAt, &pg.UpdatedAt)
	return &pg, err
}

func (s *Store) Update(ctx context.Context, id string, p Page) (*Page, error) {
	var pg Page
	err := s.Pool.QueryRow(ctx, `
		UPDATE pages SET title = $2, emoji = $3, body = $4, tags = $5
		WHERE id = $1
		RETURNING id, title, emoji, body, tags, word_count, author_id, created_at, updated_at`,
		id, p.Title, p.Emoji, p.Body, p.Tags).Scan(
		&pg.ID, &pg.Title, &pg.Emoji, &pg.Body, &pg.Tags,
		&pg.WordCount, &pg.AuthorID, &pg.CreatedAt, &pg.UpdatedAt)
	if err == pgx.ErrNoRows {
		return nil, nil
	}
	return &pg, err
}

func (s *Store) Delete(ctx context.Context, id string) error {
	_, err := s.Pool.Exec(ctx, `DELETE FROM pages WHERE id = $1`, id)
	return err
}

// All возвращает все страницы (для экспорта всего пространства).
func (s *Store) All(ctx context.Context) ([]Page, error) {
	res, err := s.List(ctx, ListParams{Page: 1, Limit: 100})
	if err != nil {
		return nil, err
	}
	return res.Items, nil
}
