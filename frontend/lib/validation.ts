// F2 — Кастомная валидация (клиент). Те же правила дублируются на сервере
// (backend/internal/validate). Каждая функция возвращает строку-ошибку или ""
// (пусто = поле валидно).

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Validity = "neutral" | "valid" | "error";

export interface FieldState {
  validity: Validity;
  message: string;
}

export function workspaceName(v: string): FieldState {
  const n = v.trim().length;
  if (n === 0) return { validity: "neutral", message: "" };
  if (n < 3) return { validity: "error", message: "Минимум 3 символа." };
  if (n > 50) return { validity: "error", message: "Максимум 50 символов." };
  return { validity: "valid", message: `✓ Всё в порядке. (${n} / 50)` };
}

export function slug(v: string): FieldState {
  if (v.trim().length === 0) return { validity: "neutral", message: "" };
  if (!SLUG_RE.test(v))
    return {
      validity: "error",
      message: "Только строчные латинские буквы, цифры и дефисы. Без пробелов и символов.",
    };
  return { validity: "valid", message: "✓ Адрес доступен." };
}

export function email(v: string, required = false): FieldState {
  if (v.trim().length === 0)
    return required
      ? { validity: "error", message: "Укажите e-mail." }
      : { validity: "neutral", message: "" };
  if (!EMAIL_RE.test(v.trim()))
    return { validity: "error", message: "Введите корректный e-mail, например you@example.com." };
  return { validity: "valid", message: "✓ Отлично." };
}

export function password(v: string): FieldState {
  if (v.length === 0) return { validity: "neutral", message: "" };
  if (v.length < 8) return { validity: "error", message: "Минимум 8 символов." };
  if (!/[0-9]/.test(v))
    return { validity: "error", message: "Пароль должен содержать хотя бы одну цифру." };
  return { validity: "valid", message: "✓ Надёжный пароль." };
}

export function nonEmpty(v: string, label = "Поле"): FieldState {
  if (v.trim().length === 0) return { validity: "neutral", message: "" };
  return { validity: "valid", message: "✓ Отлично." };
}
