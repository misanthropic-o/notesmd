// Общие типы и классы ошибок — используются и удалённым клиентом (api.ts),
// и локальным хранилищем (localStore.ts). Вынесено отдельно, чтобы не было
// циклической зависимости между ними.

export interface User {
  id: string;
  email: string;
  name: string;
  bio: string;
  avatarEmoji: string;
  createdAt: string;
}

export interface AuthResult {
  token: string;
  user: User;
}

export interface MeResult {
  user: User;
  stats: { authored: number; workspace: number };
}

export interface Page {
  id: string;
  title: string;
  emoji: string;
  body: string;
  tags: string[];
  wordCount: number;
  authorId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListResult {
  items: Page[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListQuery {
  search?: string;
  tag?: string;
  sort?: "updated" | "created" | "title";
  page?: number;
  limit?: number;
}

export interface PageView {
  page: Page;
  html: string;
}

export interface ExportFile {
  blob: Blob;
  filename: string;
}

// Ошибка с полевой валидацией (422/409).
export class ValidationError extends Error {
  errors: Record<string, string>;
  constructor(errors: Record<string, string>) {
    super(Object.values(errors)[0] || "Ошибка валидации");
    this.errors = errors;
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
