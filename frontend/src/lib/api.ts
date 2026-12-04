import { clearToken, getToken, saveToken } from './session';

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
const API_BASE_URL = (
  configuredApiUrl && configuredApiUrl.length > 0
    ? configuredApiUrl
    : 'http://localhost:3000'
).replace(/\/+$/, '');

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errors?: ApiFieldError[];

  constructor(status: number, message: string, errors?: ApiFieldError[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

function defaultStatusMessage(status: number): string {
  if (status === 401) {
    return 'No autorizado';
  }
  if (status === 403) {
    return 'No tienes permisos para realizar esta acción';
  }
  if (status === 404) {
    return 'Recurso no encontrado';
  }
  if (status >= 500) {
    return 'Error interno del servidor';
  }
  return 'No se pudo completar la solicitud';
}

function parseFieldErrors(value: unknown): ApiFieldError[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const parsed: ApiFieldError[] = [];
  for (const item of value) {
    if (
      typeof item === 'object' &&
      item !== null &&
      typeof (item as Record<string, unknown>).field === 'string' &&
      typeof (item as Record<string, unknown>).message === 'string'
    ) {
      parsed.push({
        field: (item as Record<string, string>).field,
        message: (item as Record<string, string>).message,
      });
    }
  }

  return parsed.length > 0 ? parsed : undefined;
}

function parseErrorPayload(
  rawBody: string,
  status: number,
): { message: string; errors?: ApiFieldError[] } {
  if (!rawBody) {
    return { message: defaultStatusMessage(status) };
  }

  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (typeof parsed !== 'object' || parsed === null) {
      return { message: defaultStatusMessage(status) };
    }

    const record = parsed as Record<string, unknown>;
    let message = defaultStatusMessage(status);

    if (
      typeof record.message === 'string' &&
      record.message.trim().length > 0
    ) {
      message = record.message;
    } else if (Array.isArray(record.message)) {
      const joined = record.message
        .filter((entry): entry is string => typeof entry === 'string')
        .join(', ');
      if (joined.length > 0) {
        message = joined;
      }
    }

    const errors = parseFieldErrors(record.errors);
    return { message, errors };
  } catch {
    return { message: defaultStatusMessage(status) };
  }
}

export async function api<T>(
  path: string,
  options?: ApiRequestOptions,
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const isLoginPath =
    normalizedPath === '/auth/login' ||
    normalizedPath.startsWith('/auth/login?');

  const headers = new Headers();

  if (!isLoginPath) {
    const token = getToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const hasBody = options?.body !== undefined;
  if (hasBody) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    method: options?.method ?? 'GET',
    headers,
    body: hasBody ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const rawBody = await response.text().catch(() => '');
    const { message, errors } = parseErrorPayload(rawBody, response.status);

    if (response.status === 401 && !isLoginPath) {
      clearToken();
      if (typeof window !== 'undefined') {
        window.location.replace('/login');
      }
    }

    throw new ApiError(response.status, message, errors);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const rawBody = await response.text();
  if (!rawBody) {
    return undefined as T;
  }

  return JSON.parse(rawBody) as T;
}

export async function login(username: string, password: string): Promise<void> {
  const data = await api<{ accessToken: string }>('/auth/login', {
    method: 'POST',
    body: { username, password },
  });

  if (!data || typeof data.accessToken !== 'string' || !data.accessToken) {
    throw new ApiError(500, 'Respuesta de autenticación inválida');
  }

  saveToken(data.accessToken);
}
