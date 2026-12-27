import type { Gender } from '../shared/types';

// Access token is kept strictly in JS memory (never in localStorage or sessionStorage)
let memoryToken: string | null = null;
let audienceViewPref: Gender = 'female';

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setAudienceViewPref(gender: Gender) {
  audienceViewPref = gender;
}

export function getAudienceViewPref(): Gender {
  return audienceViewPref;
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  requestId?: string;

  constructor(message: string, code: string, status: number, requestId?: string) {
    super(message);
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

let refreshInFlight: Promise<boolean> | null = null;

/** Silent session refresh using the HttpOnly rotating cookie (single-flight). */
export async function refreshSession(): Promise<{ token: string; user: unknown } | null> {
  try {
    const res = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-Arasteh-Client': 'web' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token: string; user: unknown };
    memoryToken = data.token;
    return data;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, retried = false): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  headers.set('X-Audience-View', audienceViewPref);
  headers.set('X-Arasteh-Client', 'web');

  const res = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  if (res.status === 401 && memoryToken && !retried && !path.startsWith('/auth/')) {
    refreshInFlight ||= refreshSession().then((r) => Boolean(r)).finally(() => {
      refreshInFlight = null;
    });
    if (await refreshInFlight) return apiFetch<T>(path, options, true);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(
      data.message || 'خطایی در ارتباط با سرور رخ داد.',
      data.code || 'API_ERROR',
      res.status,
      data.requestId
    );
  }
  return data as T;
}
