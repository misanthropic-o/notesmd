// Package markdown оборачивает библиотеку goldmark — это и есть требуемая
// "библиотека для обработки markdown". Здесь исходный Markdown превращается
// в безопасный HTML с поддержкой GitHub-разметки (таблицы, задачи, ~~зачёркивание~~).
package markdown

import (
	"bytes"
	"regexp"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/parser"
	"github.com/yuin/goldmark/renderer/html"
)

var md = goldmark.New(
	goldmark.WithExtensions(
		extension.GFM, // таблицы, чек-листы, автоссылки, ~~зачёркивание~~
	),
	goldmark.WithParserOptions(
		parser.WithAutoHeadingID(),
	),
	goldmark.WithRendererOptions(
		html.WithHardWraps(),
		// XHTMLUnsafe НЕ включаем — сырой HTML экранируется, это защищает от XSS.
	),
)

// ToHTML рендерит Markdown в HTML-строку.
func ToHTML(source string) (string, error) {
	var buf bytes.Buffer
	if err := md.Convert([]byte(source), &buf); err != nil {
		return "", err
	}
	return buf.String(), nil
}

var wordRe = regexp.MustCompile(`\S+`)

// WordCount считает количество слов в исходном тексте.
func WordCount(source string) int {
	return len(wordRe.FindAllString(strings.TrimSpace(source), -1))
}
