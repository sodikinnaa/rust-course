import type { ApiError, CourseResponse, LessonResponse, MeResponse, SubmitResponse } from '../../src/shared';

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...init.headers },
    });
  } catch {
    throw new ApiFailure(0, "Couldn't reach the server. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const message = (data as ApiError | null)?.error ?? `Request failed (HTTP ${res.status}).`;
    throw new ApiFailure(res.status, message);
  }
  return data as T;
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  course: () => request<CourseResponse>('/api/course'),
  lesson: (id: string) => request<LessonResponse>(`/api/lessons/${encodeURIComponent(id)}`),
  me: () => request<MeResponse>('/api/me'),
  run: (lessonId: string, code: string) => post<SubmitResponse>('/api/run', { lessonId, code }),
  submit: (lessonId: string, code: string) => post<SubmitResponse>('/api/submit', { lessonId, code }),
  logout: () => post<{ ok: true }>('/api/auth/logout', {}),
};
