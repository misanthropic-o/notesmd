// notes.md — Go backend.
// Запуск:
//   set DATABASE_URL=postgres://postgres:postgres@localhost:5432/notesmd
//   go run .
package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"notesmd/internal/api"
	"notesmd/internal/store"
)

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func main() {
	dsn := env("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/notesmd?sslmode=disable")
	addr := env("ADDR", ":8080")
	origin := env("CORS_ORIGIN", "http://localhost:3000")
	// Любой localhost-origin (удобно в разработке: dev-сервер может слушать
	// любой порт). Безопасно, т.к. авторизация на bearer-токенах, не на cookie.
	allowLocalhost := func(r *http.Request, o string) bool {
		return o == origin ||
			strings.HasPrefix(o, "http://localhost:") ||
			strings.HasPrefix(o, "http://127.0.0.1:")
	}

	ctx := context.Background()
	st, err := store.New(ctx, dsn)
	if err != nil {
		log.Fatalf("не удалось подключиться к БД: %v", err)
	}
	defer st.Close()

	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(15 * time.Second))
	r.Use(cors.Handler(cors.Options{
		AllowOriginFunc:  allowLocalhost,
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Content-Type", "Authorization"},
		AllowCredentials: true,
	}))

	a := &api.API{Store: st}
	r.Mount("/", a.Routes())

	log.Printf("notes.md backend слушает %s (CORS origin: %s)", addr, origin)
	if err := http.ListenAndServe(addr, r); err != nil {
		log.Fatal(err)
	}
}
