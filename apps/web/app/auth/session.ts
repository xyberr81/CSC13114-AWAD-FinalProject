export type UserRole = 'admin' | 'ta' | 'student';

export interface SessionUser {
  id: number;
  email: string;
  role: UserRole;
}

export interface StoredSession {
  token: string;
  expiresAt: string;
  user: SessionUser;
}

const STORAGE_KEY = 'leetkob.session';

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readSession(): StoredSession | null {
  const storage = safeStorage();
  if (!storage) return null;
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.token !== 'string' ||
      typeof parsed.expiresAt !== 'string' ||
      !parsed.user ||
      typeof parsed.user.id !== 'number' ||
      typeof parsed.user.email !== 'string' ||
      typeof parsed.user.role !== 'string'
    ) {
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    if (Date.parse(parsed.expiresAt) <= Date.now()) {
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed as StoredSession;
  } catch {
    storage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function writeSession(session: StoredSession): void {
  const storage = safeStorage();
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  const storage = safeStorage();
  if (!storage) return;
  storage.removeItem(STORAGE_KEY);
}

export function getAccessToken(): string | null {
  return readSession()?.token ?? null;
}
