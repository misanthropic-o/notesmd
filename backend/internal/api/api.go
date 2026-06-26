// Package api — HTTP-слой: маршруты, кодирование JSON, экспорт документов.
package api

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"notesmd/internal/markdown"
	"notesmd/internal/store"
	"notesmd/internal/validate"
)

type API struct{ Store *store.Store }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Use(a.withUser) // мягкая аутентификация для всех маршрутов

	r.Get("/api/health", a.health)
	r.Get("/api/tags", a.tags)

	// Аутентификация и профиль
	r.Post("/api/auth/register", a.register)
	r.Post("/api/auth/login", a.login)
	r.Post("/api/auth/logout", a.logout)
	r.Get("/api/auth/me", a.me)
	r.Put("/api/auth/profile", a.requireAuth(a.updateProfile))

	r.Route("/api/pages", func(r chi.Router) {
		r.Get("/", a.listPages)                    // F1 поиск/фильтр + F9 пагинация (публично)
		r.Get("/{id}", a.getPage)                  // публично
		r.Get("/{id}/export", a.exportPage)        // F6 выгрузка одного документа (публично)
		r.Post("/", a.requireAuth(a.createPage))   // изменения требуют входа
		r.Put("/{id}", a.requireAuth(a.updatePage))
		r.Delete("/{id}", a.requireAuth(a.deletePage))
	})

	r.Get("/api/export", a.exportAll)                      // F6 выгрузка всего пространства (ZIP)
	r.Post("/api/validate/workspace", a.validateWorkspace) // F2 серверная валидация
	return r
}

// ---------- помощники ----------

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func httpErr(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

// ---------- handlers ----------

func (a *API) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{"ok": true, "time": time.Now()})
}

func (a *API) tags(w http.ResponseWriter, r *http.Request) {
	tags, err := a.Store.Tags(r.Context())
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"tags": tags})
}

func (a *API) listPages(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))

	res, err := a.Store.List(r.Context(), store.ListParams{
		Search: q.Get("search"),
		Tag:    q.Get("tag"),
		Sort:   q.Get("sort"),
		Page:   page,
		Limit:  limit,
	})
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, res)
}

// pageResponse дополняет страницу отрендеренным HTML.
func pageResponse(p *store.Page) map[string]any {
	html, _ := markdown.ToHTML(p.Body)
	return map[string]any{"page": p, "html": html}
}

func (a *API) getPage(w http.ResponseWriter, r *http.Request) {
	p, err := a.Store.Get(r.Context(), chi.URLParam(r, "id"))
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	if p == nil {
		httpErr(w, 404, "Страница не найдена")
		return
	}
	writeJSON(w, 200, pageResponse(p))
}

type pageInput struct {
	Title string   `json:"title"`
	Emoji string   `json:"emoji"`
	Body  string   `json:"body"`
	Tags  []string `json:"tags"`
}

func (in pageInput) toPage() store.Page {
	emoji := in.Emoji
	if strings.TrimSpace(emoji) == "" {
		emoji = "📄"
	}
	tags := in.Tags
	if tags == nil {
		tags = []string{}
	}
	return store.Page{Title: strings.TrimSpace(in.Title), Emoji: emoji, Body: in.Body, Tags: tags}
}

func (a *API) createPage(w http.ResponseWriter, r *http.Request) {
	var in pageInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpErr(w, 400, "Некорректный JSON")
		return
	}
	if in.Title == "" {
		in.Title = "Без названия"
	}
	if msg := validate.Title(in.Title); msg != "" {
		writeJSON(w, 422, map[string]any{"errors": validate.Errors{"title": msg}})
		return
	}
	var authorID *string
	if u := currentUser(r); u != nil {
		authorID = &u.ID
	}
	p, err := a.Store.Create(r.Context(), in.toPage(), authorID)
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 201, pageResponse(p))
}

func (a *API) updatePage(w http.ResponseWriter, r *http.Request) {
	var in pageInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpErr(w, 400, "Некорректный JSON")
		return
	}
	if msg := validate.Title(in.Title); msg != "" {
		writeJSON(w, 422, map[string]any{"errors": validate.Errors{"title": msg}})
		return
	}
	p, err := a.Store.Update(r.Context(), chi.URLParam(r, "id"), in.toPage())
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	if p == nil {
		httpErr(w, 404, "Страница не найдена")
		return
	}
	writeJSON(w, 200, pageResponse(p))
}

func (a *API) deletePage(w http.ResponseWriter, r *http.Request) {
	if err := a.Store.Delete(r.Context(), chi.URLParam(r, "id")); err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	w.WriteHeader(204)
}

// F2 — серверная кастомная валидация формы пространства.
func (a *API) validateWorkspace(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name  string `json:"name"`
		Slug  string `json:"slug"`
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpErr(w, 400, "Некорректный JSON")
		return
	}
	errs := validate.Errors{}
	if msg := validate.WorkspaceName(in.Name); msg != "" {
		errs.Add("name", msg)
	}
	if msg := validate.Slug(in.Slug); msg != "" {
		errs.Add("slug", msg)
	}
	if in.Email != "" {
		if msg := validate.Email(in.Email); msg != "" {
			errs.Add("email", msg)
		}
	}
	writeJSON(w, 200, map[string]any{"ok": errs.OK(), "errors": errs})
}

// ---------- F6: экспорт ----------

func (a *API) exportPage(w http.ResponseWriter, r *http.Request) {
	p, err := a.Store.Get(r.Context(), chi.URLParam(r, "id"))
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	if p == nil {
		httpErr(w, 404, "Страница не найдена")
		return
	}
	format := r.URL.Query().Get("format")
	name := safeFileName(p.Title)

	switch format {
	case "md", "":
		attach(w, name+".md", "text/markdown; charset=utf-8")
		fmt.Fprintf(w, "# %s\n\n%s\n", p.Title, p.Body)
	case "html":
		body, _ := markdown.ToHTML(p.Body)
		attach(w, name+".html", "text/html; charset=utf-8")
		fmt.Fprint(w, htmlDocument(p.Title, body))
	case "json":
		attach(w, name+".json", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(p)
	default:
		httpErr(w, 400, "Неизвестный формат экспорта (md|html|json)")
	}
}

// exportAll отдаёт всё пространство как ZIP-архив из .md файлов + backup.json.
func (a *API) exportAll(w http.ResponseWriter, r *http.Request) {
	pages, err := a.Store.All(r.Context())
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	attach(w, "notes-md-backup.zip", "application/zip")
	zw := zip.NewWriter(w)
	defer zw.Close()

	for i, p := range pages {
		f, err := zw.Create(fmt.Sprintf("%02d-%s.md", i+1, safeFileName(p.Title)))
		if err != nil {
			return
		}
		fmt.Fprintf(f, "# %s\n\n%s\n", p.Title, p.Body)
	}
	if jf, err := zw.Create("backup.json"); err == nil {
		_ = json.NewEncoder(jf).Encode(pages)
	}
}

// attach задаёт заголовки скачивания. Для не-ASCII имён (кириллица) по RFC 6266
// отдаём filename*=UTF-8'' (корректное имя) + ASCII-фолбэк в filename=.
func attach(w http.ResponseWriter, filename, contentType string) {
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(
		`attachment; filename="%s"; filename*=UTF-8''%s`,
		asciiFallback(filename), url.PathEscape(filename)))
}

func safeFileName(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		s = "untitled"
	}
	repl := strings.NewReplacer("/", "-", "\\", "-", ":", "-", "*", "", "?", "",
		"\"", "", "<", "", ">", "", "|", "", " ", "-")
	return repl.Replace(s)
}

// asciiFallback оставляет только безопасные ASCII-символы для filename=.
func asciiFallback(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9',
			r == '.', r == '-', r == '_':
			b.WriteRune(r)
		}
	}
	out := strings.Trim(b.String(), "-")
	if out == "" || out == ".md" || out == ".html" || out == ".json" {
		return "document" + out
	}
	return out
}

func htmlDocument(title, body string) string {
	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="ru"><head><meta charset="UTF-8"><title>%s</title>
<style>body{font-family:-apple-system,Segoe UI,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6;color:#37352f}
code{font-family:ui-monospace,Consolas,monospace;background:#f6f6f4;padding:2px 5px;border-radius:4px}
pre{background:#f6f6f4;padding:14px;border-radius:8px;overflow:auto}
blockquote{border-left:3px solid #e9e9e7;margin:0;padding-left:16px;color:#73726e}</style>
</head><body><h1>%s</h1>%s</body></html>`, title, title, body)
}
