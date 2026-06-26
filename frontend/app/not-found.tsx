import Link from "next/link";

// F10 — страница ошибки 404.
export default function NotFound() {
  return (
    <div className="error-page">
      <div className="error-card">
        <div className="error-emoji">🧭</div>
        <div className="error-code">ОШИБКА 404 · СТРАНИЦА НЕ НАЙДЕНА</div>
        <h1 className="error-title">Эта страница куда-то пропала.</h1>
        <p className="error-text">
          Заметка, которую вы ищете, была перемещена, удалена или никогда не существовала. Бывает.
          Давайте вернёмся туда, где есть что-то полезное.
        </p>
        <div className="error-actions">
          <Link href="/" className="btn primary" style={{ textDecoration: "none" }}>
            ← В рабочее пространство
          </Link>
          <Link href="/pages" className="btn" style={{ textDecoration: "none" }}>
            Все страницы
          </Link>
        </div>
        <p className="muted" style={{ marginTop: 28, fontSize: 12 }}>
          Если это повторяется, возможно, пропала связь — проверьте баннер вверху приложения.
        </p>
      </div>
    </div>
  );
}
