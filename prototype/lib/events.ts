// Простая шина событий, чтобы боковой список страниц обновлялся после
// создания / переименования / удаления страницы в любом месте приложения.
export const PAGES_CHANGED = "notesmd:pages-changed";

export function emitPagesChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PAGES_CHANGED));
}

export function onPagesChanged(handler: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PAGES_CHANGED, handler);
  return () => window.removeEventListener(PAGES_CHANGED, handler);
}
