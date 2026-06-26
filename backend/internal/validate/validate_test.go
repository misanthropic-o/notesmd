package validate

import "testing"

func TestSlug(t *testing.T) {
	ok := []string{"notes", "my-notes", "a1-b2-c3"}
	bad := []string{"Notes", "my notes", "мои-заметки", "trailing-", "-lead", "a--b", "x!"}
	for _, v := range ok {
		if msg := Slug(v); msg != "" {
			t.Errorf("Slug(%q) должно быть валидно, получили %q", v, msg)
		}
	}
	for _, v := range bad {
		if Slug(v) == "" {
			t.Errorf("Slug(%q) должно быть невалидно", v)
		}
	}
}

func TestEmail(t *testing.T) {
	if Email("you@example.com") != "" {
		t.Error("корректный e-mail отвергнут")
	}
	for _, v := range []string{"alex@@mail", "no-at", "a@b", "a@b.", "@b.com"} {
		if Email(v) == "" {
			t.Errorf("Email(%q) должно быть невалидно", v)
		}
	}
}

func TestPassword(t *testing.T) {
	if Password("secret123") != "" {
		t.Error("корректный пароль отвергнут")
	}
	if Password("short1") == "" {
		t.Error("короткий пароль должен быть отвергнут")
	}
	if Password("nodigitshere") == "" {
		t.Error("пароль без цифры должен быть отвергнут")
	}
}

func TestWorkspaceNameAndTitle(t *testing.T) {
	if WorkspaceName("ab") == "" {
		t.Error("имя < 3 символов должно быть отвергнуто")
	}
	if WorkspaceName("notes.md") != "" {
		t.Error("валидное имя отвергнуто")
	}
	if Title("") == "" {
		t.Error("пустой заголовок должен быть отвергнут")
	}
	if Title("Проект Атлас") != "" {
		t.Error("валидный заголовок отвергнут")
	}
}
