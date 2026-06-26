package api

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"notesmd/internal/store"
	"notesmd/internal/validate"
)

type ctxKey int

const userKey ctxKey = 0
const sessionTTL = 30 * 24 * time.Hour // 30 дней

// withUser — мягкая аутентификация: если есть валидный bearer-токен,
// кладёт пользователя в контекст (иначе ничего).
func (a *API) withUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if token := bearer(r); token != "" {
			if u, err := a.Store.UserBySession(r.Context(), token); err == nil && u != nil {
				r = r.WithContext(context.WithValue(r.Context(), userKey, u))
			}
		}
		next.ServeHTTP(w, r)
	})
}

func currentUser(r *http.Request) *store.User {
	u, _ := r.Context().Value(userKey).(*store.User)
	return u
}

// requireAuth — жёсткая защита: без пользователя возвращает 401.
func (a *API) requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if currentUser(r) == nil {
			httpErr(w, http.StatusUnauthorized, "Требуется вход в аккаунт")
			return
		}
		next(w, r)
	}
}

func bearer(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if strings.HasPrefix(h, "Bearer ") {
		return strings.TrimSpace(strings.TrimPrefix(h, "Bearer "))
	}
	return ""
}

// ---- handlers -----------------------------------------------------------

func (a *API) register(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name, Email, Password string
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpErr(w, 400, "Некорректный JSON")
		return
	}
	errs := validate.Errors{}
	if strings.TrimSpace(in.Name) == "" {
		errs.Add("name", "Укажите имя.")
	}
	if msg := validate.Email(in.Email); msg != "" {
		errs.Add("email", msg)
	}
	if msg := validate.Password(in.Password); msg != "" {
		errs.Add("password", msg)
	}
	if !errs.OK() {
		writeJSON(w, 422, map[string]any{"errors": errs})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	u, err := a.Store.CreateUser(r.Context(), in.Email, strings.TrimSpace(in.Name), string(hash))
	if err == store.ErrEmailTaken {
		writeJSON(w, 409, map[string]any{"errors": validate.Errors{"email": "Этот e-mail уже зарегистрирован."}})
		return
	}
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	a.issueSession(w, r, u)
}

func (a *API) login(w http.ResponseWriter, r *http.Request) {
	var in struct{ Email, Password string }
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpErr(w, 400, "Некорректный JSON")
		return
	}
	u, hash, err := a.Store.CredentialsByEmail(r.Context(), in.Email)
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	if u == nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password)) != nil {
		httpErr(w, 401, "Неверный e-mail или пароль")
		return
	}
	a.issueSession(w, r, u)
}

func (a *API) issueSession(w http.ResponseWriter, r *http.Request, u *store.User) {
	token, err := a.Store.CreateSession(r.Context(), u.ID, r.UserAgent(), sessionTTL)
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"token": token, "user": u})
}

func (a *API) logout(w http.ResponseWriter, r *http.Request) {
	if token := bearer(r); token != "" {
		_ = a.Store.DeleteSession(r.Context(), token)
	}
	w.WriteHeader(204)
}

func (a *API) me(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	if u == nil {
		httpErr(w, 401, "Не авторизован")
		return
	}
	mine, _ := a.Store.CountPagesByAuthor(r.Context(), u.ID)
	total, _ := a.Store.CountPages(r.Context())
	writeJSON(w, 200, map[string]any{
		"user":  u,
		"stats": map[string]int{"authored": mine, "workspace": total},
	})
}

func (a *API) updateProfile(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var in struct {
		Name, Bio, AvatarEmoji string
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpErr(w, 400, "Некорректный JSON")
		return
	}
	if strings.TrimSpace(in.Name) == "" {
		writeJSON(w, 422, map[string]any{"errors": validate.Errors{"name": "Имя не может быть пустым."}})
		return
	}
	emoji := strings.TrimSpace(in.AvatarEmoji)
	if emoji == "" {
		emoji = "🙂"
	}
	updated, err := a.Store.UpdateProfile(r.Context(), u.ID, strings.TrimSpace(in.Name), in.Bio, emoji)
	if err != nil {
		httpErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"user": updated})
}
