package markdown

import "testing"

func TestToHTML(t *testing.T) {
	out, err := ToHTML("# Привет\n\n- [x] готово\n- [ ] нет\n\n**жирный** и `код`")
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"<h1", "Привет", "<strong>жирный</strong>", "<code>код</code>", "checkbox"} {
		if !contains(out, want) {
			t.Errorf("ожидали подстроку %q в выводе:\n%s", want, out)
		}
	}
}

func TestToHTMLEscapesRawHTML(t *testing.T) {
	// Сырой HTML должен экранироваться (защита от XSS): без html.WithUnsafe.
	out, err := ToHTML("<script>alert(1)</script>")
	if err != nil {
		t.Fatal(err)
	}
	if contains(out, "<script>") {
		t.Errorf("сырой <script> не должен попадать в вывод: %s", out)
	}
}

func TestWordCount(t *testing.T) {
	if got := WordCount("  раз два   три "); got != 3 {
		t.Errorf("WordCount = %d, ожидали 3", got)
	}
	if got := WordCount(""); got != 0 {
		t.Errorf("WordCount пустой = %d, ожидали 0", got)
	}
}

func contains(s, sub string) bool {
	return len(sub) == 0 || (len(s) >= len(sub) && indexOf(s, sub) >= 0)
}

func indexOf(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}
