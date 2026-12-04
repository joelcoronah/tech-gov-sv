const ACCESS_TOKEN_KEY = 'accessToken';

export type UserRole = 'admin' | 'manager';

export interface SessionUser {
  username: string;
  role: UserRole;
}

type SessionListener = () => void;

interface DecodedPayload {
  user: SessionUser;
  exp: number | null;
}

type ParseTokenResult =
  | { status: 'valid'; payload: DecodedPayload }
  | { status: 'expired' }
  | { status: 'invalid' };

interface CachedSnapshot {
  rawToken: string | null | undefined;
  user: SessionUser | null;
  exp: number | null;
}

const listeners = new Set<SessionListener>();

const snapshotCache: CachedSnapshot = {
  rawToken: undefined,
  user: null,
  exp: null,
};

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function resetSnapshotCache(rawToken: string | null = null): void {
  snapshotCache.rawToken = rawToken;
  snapshotCache.user = null;
  snapshotCache.exp = null;
}

function removeStoredTokenSilently(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

function isUserRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'manager';
}

function decodeBase64UrlToUtf8(segment: string): string | null {
  if (!segment) {
    return null;
  }

  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (base64.length % 4)) % 4;
  if (padLength === 3) {
    return null;
  }

  const padded = base64 + '='.repeat(padLength);

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function parseJwtToken(token: string): ParseTokenResult {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { status: 'invalid' };
  }

  const jsonText = decodeBase64UrlToUtf8(parts[1]);
  if (!jsonText) {
    return { status: 'invalid' };
  }

  let rawPayload: unknown;
  try {
    rawPayload = JSON.parse(jsonText);
  } catch {
    return { status: 'invalid' };
  }

  if (
    typeof rawPayload !== 'object' ||
    rawPayload === null ||
    Array.isArray(rawPayload)
  ) {
    return { status: 'invalid' };
  }

  const record = rawPayload as Record<string, unknown>;
  const { username, role, exp } = record;

  if (typeof username !== 'string' || username.trim().length === 0) {
    return { status: 'invalid' };
  }

  if (!isUserRole(role)) {
    return { status: 'invalid' };
  }

  let normalizedExp: number | null = null;
  if (exp !== undefined) {
    if (typeof exp !== 'number' || !Number.isFinite(exp)) {
      return { status: 'invalid' };
    }
    if (exp * 1000 <= Date.now()) {
      return { status: 'expired' };
    }
    normalizedExp = exp;
  }

  return {
    status: 'valid',
    payload: {
      user: { username, role },
      exp: normalizedExp,
    },
  };
}

export function getToken(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveToken(accessToken: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  } catch {
    // Ignore storage write errors in restricted environments.
  }
  snapshotCache.rawToken = undefined;
  notifyListeners();
}

export function clearToken(): void {
  removeStoredTokenSilently();
  resetSnapshotCache(null);
  notifyListeners();
}

function resolveSession(notifyOnExpire: boolean): SessionUser | null {
  const rawToken = getToken();

  if (rawToken === null) {
    resetSnapshotCache(null);
    return null;
  }

  if (rawToken === snapshotCache.rawToken) {
    if (
      snapshotCache.user !== null &&
      snapshotCache.exp !== null &&
      snapshotCache.exp * 1000 <= Date.now()
    ) {
      if (notifyOnExpire) {
        clearToken();
      } else {
        removeStoredTokenSilently();
        resetSnapshotCache(null);
      }
      return null;
    }
    return snapshotCache.user;
  }

  const parsed = parseJwtToken(rawToken);
  switch (parsed.status) {
    case 'valid':
      snapshotCache.rawToken = rawToken;
      snapshotCache.user = parsed.payload.user;
      snapshotCache.exp = parsed.payload.exp;
      return snapshotCache.user;
    case 'expired':
      if (notifyOnExpire) {
        clearToken();
      } else {
        removeStoredTokenSilently();
        resetSnapshotCache(null);
      }
      return null;
    case 'invalid':
      resetSnapshotCache(rawToken);
      return null;
    default: {
      const exhaustive: never = parsed;
      return exhaustive;
    }
  }
}

export function readSession(): SessionUser | null {
  return resolveSession(true);
}

export function getSessionSnapshot(): SessionUser | null {
  return resolveSession(false);
}

export function getServerSessionSnapshot(): undefined {
  return undefined;
}

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === ACCESS_TOKEN_KEY) {
      snapshotCache.rawToken = undefined;
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}
