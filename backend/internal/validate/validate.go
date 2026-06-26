// Package validate — кастомная валидация на сервере (F2).
// Те же правила продублированы на клиенте (frontend/lib/validation.ts),
// но сервер — последняя линия обороны и не доверяет входным данным.
package validate

import (
	"regexp"
	"strings"
	"unicode/utf8"
)

// Errors — карта поле→сообщение.
type Errors map[string]string

func (e Errors) Add(field, msg string) { e[field] = msg }
func (e Errors) OK() bool              { return len(e) == 0 }

var (
	slugRe  = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	emailRe = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)
)

// Title: непустой, не длиннее 200 символов.
func Title(v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		return "Название не может быть пустым."
	}
	if utf8.RuneCountInString(v) > 200 {
		return "Слишком длинное название (макс. 200 символов)."
	}
	return ""
}

// WorkspaceName: 3–50 символов.
func WorkspaceName(v string) string {
	n := utf8.RuneCountInString(strings.TrimSpace(v))
	if n < 3 {
		return "Минимум 3 символа."
	}
	if n > 50 {
		return "Максимум 50 символов."
	}
	return ""
}

// Slug: только строчные латинские буквы, цифры и дефисы.
func Slug(v string) string {
	if !slugRe.MatchString(v) {
		return "Только строчные латинские буквы, цифры и дефисы. Без пробелов и символов."
	}
	return ""
}

// Email: формат you@example.com.
func Email(v string) string {
	if !emailRe.MatchString(strings.TrimSpace(v)) {
		return "Введите корректный e-mail, например you@example.com."
	}
	return ""
}

// Password: минимум 8 символов и хотя бы одна цифра.
func Password(v string) string {
	if utf8.RuneCountInString(v) < 8 {
		return "Минимум 8 символов."
	}
	if !strings.ContainsAny(v, "0123456789") {
		return "Пароль должен содержать хотя бы одну цифру."
	}
	return ""
}
