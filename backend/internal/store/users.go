package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// User — учётная запись и профиль (без пароля в JSON).
type User struct {
	ID          string    `json:"id"`
	Email       string    `json:"email"`
	Name        string    `json:"name"`
	Bio         string    `json:"bio"`
	AvatarEmoji string    `json:"avatarEmoji"`
	CreatedAt   time.Time `json:"createdAt"`
}

var ErrEmailTaken = errors.New("email уже зарегистрирован")

// CreateUser создаёт пользователя; вернёт ErrEmailTaken, если e-mail занят.
func (s *Store) CreateUser(ctx context.Context, email, name, passwordHash string) (*User, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	var exists bool
	if err := s.Pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE email=$1)`, email).Scan(&exists); err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrEmailTaken
	}
	var u User
	err := s.Pool.QueryRow(ctx, `
		INSERT INTO users (email, name, password_hash)
		VALUES ($1, $2, $3)
		RETURNING id, email, name, bio, avatar_emoji, created_at`,
		email, name, passwordHash).Scan(
		&u.ID, &u.Email, &u.Name, &u.Bio, &u.AvatarEmoji, &u.CreatedAt)
	return &u, err
}

// CredentialsByEmail возвращает пользователя и его хэш пароля для входа.
func (s *Store) CredentialsByEmail(ctx context.Context, email string) (*User, string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	var u User
	var hash string
	err := s.Pool.QueryRow(ctx, `
		SELECT id, email, name, bio, avatar_emoji, created_at, password_hash
		FROM users WHERE email=$1`, email).Scan(
		&u.ID, &u.Email, &u.Name, &u.Bio, &u.AvatarEmoji, &u.CreatedAt, &hash)
	if err == pgx.ErrNoRows {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", err
	}
	return &u, hash, nil
}

func (s *Store) GetUser(ctx context.Context, id string) (*User, error) {
	var u User
	err := s.Pool.QueryRow(ctx, `
		SELECT id, email, name, bio, avatar_emoji, created_at FROM users WHERE id=$1`, id).Scan(
		&u.ID, &u.Email, &u.Name, &u.Bio, &u.AvatarEmoji, &u.CreatedAt)
	if err == pgx.ErrNoRows {
		return nil, nil
	}
	return &u, err
}

func (s *Store) UpdateProfile(ctx context.Context, id, name, bio, avatarEmoji string) (*User, error) {
	var u User
	err := s.Pool.QueryRow(ctx, `
		UPDATE users SET name=$2, bio=$3, avatar_emoji=$4 WHERE id=$1
		RETURNING id, email, name, bio, avatar_emoji, created_at`,
		id, name, bio, avatarEmoji).Scan(
		&u.ID, &u.Email, &u.Name, &u.Bio, &u.AvatarEmoji, &u.CreatedAt)
	if err == pgx.ErrNoRows {
		return nil, nil
	}
	return &u, err
}

// ---- сессии (opaque bearer-токены) --------------------------------------

func newToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func (s *Store) CreateSession(ctx context.Context, userID, userAgent string, ttl time.Duration) (string, error) {
	token, err := newToken()
	if err != nil {
		return "", err
	}
	_, err = s.Pool.Exec(ctx, `
		INSERT INTO sessions (token, user_id, user_agent, expires_at)
		VALUES ($1, $2, $3, $4)`,
		token, userID, userAgent, time.Now().Add(ttl))
	return token, err
}

// UserBySession возвращает пользователя по действующему токену (или nil).
func (s *Store) UserBySession(ctx context.Context, token string) (*User, error) {
	if token == "" {
		return nil, nil
	}
	var u User
	err := s.Pool.QueryRow(ctx, `
		SELECT u.id, u.email, u.name, u.bio, u.avatar_emoji, u.created_at
		FROM sessions s JOIN users u ON u.id = s.user_id
		WHERE s.token = $1 AND s.expires_at > now()`, token).Scan(
		&u.ID, &u.Email, &u.Name, &u.Bio, &u.AvatarEmoji, &u.CreatedAt)
	if err == pgx.ErrNoRows {
		return nil, nil
	}
	return &u, err
}

func (s *Store) DeleteSession(ctx context.Context, token string) error {
	_, err := s.Pool.Exec(ctx, `DELETE FROM sessions WHERE token=$1`, token)
	return err
}

// ---- статистика для профиля ---------------------------------------------

func (s *Store) CountPagesByAuthor(ctx context.Context, userID string) (int, error) {
	var n int
	err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM pages WHERE author_id=$1`, userID).Scan(&n)
	return n, err
}

func (s *Store) CountPages(ctx context.Context) (int, error) {
	var n int
	err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM pages`).Scan(&n)
	return n, err
}
