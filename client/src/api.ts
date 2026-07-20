import type { ApiError } from './types';

let token: string | null = sessionStorage.getItem('vibehub-token');

async function fetchToken(): Promise<string> {
  const res = await fetch('/api/session', { method: 'POST' });
  if (!res.ok) throw new Error('세션 토큰을 발급받지 못했습니다. 서버가 실행 중인지 확인하세요.');
  const data = await res.json();
  sessionStorage.setItem('vibehub-token', data.token);
  return data.token;
}

export async function getToken(): Promise<string> {
  if (!token) token = await fetchToken();
  return token;
}

export class ApiRequestError extends Error {
  data: ApiError;
  status: number;
  constructor(status: number, data: ApiError) {
    super(data.message || data.error || `HTTP ${status}`);
    this.status = status;
    this.data = data;
  }
}

export async function api<T>(path: string, opts: RequestInit = {}, retried = false): Promise<T> {
  const t = await getToken();
  const res = await fetch(path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'X-VibeHub-Token': t,
      ...(opts.headers ?? {}),
    },
  });
  if (res.status === 401 && !retried) {
    token = await fetchToken();
    return api<T>(path, opts, true);
  }
  if (!res.ok) {
    let data: ApiError;
    try {
      data = await res.json();
    } catch {
      data = { error: 'unknown', message: `HTTP ${res.status}` };
    }
    throw new ApiRequestError(res.status, data);
  }
  return res.json();
}

export const get = <T,>(path: string) => api<T>(path);
export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const put = <T,>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body: JSON.stringify(body) });
export const del = <T,>(path: string) => api<T>(path, { method: 'DELETE' });
