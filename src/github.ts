// Everything the Worker does against GitHub:
//   - OAuth code exchange + /user
//   - using a *secret gist* in the student's own account as the progress "database"
//     (progress.json + solution-<lesson>.rs files), so students keep their work.

import type { Progress } from './shared';

const API = 'https://api.github.com';
export const GIST_DESCRIPTION = 'Rust Dojo - progress and solutions (managed by the Rust Dojo app)';
const PROGRESS_FILE = 'progress.json';

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface GitHubUser {
  login: string;
  name: string | null;
  avatar_url: string;
}

interface GistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
}
interface Gist {
  id: string;
  html_url: string;
  description: string | null;
  files: Record<string, GistFile>;
}

export async function exchangeCodeForToken(
  f: typeof fetch,
  args: { clientId: string; clientSecret: string; code: string; redirectUri: string },
): Promise<string> {
  const res = await f('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'rust-dojo' },
    body: JSON.stringify({
      client_id: args.clientId,
      client_secret: args.clientSecret,
      code: args.code,
      redirect_uri: args.redirectUri,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!res.ok || !body.access_token) throw new GitHubError(res.status, body.error ?? 'token exchange failed');
  return body.access_token;
}

export class GitHubClient {
  constructor(
    private readonly token: string,
    private readonly f: typeof fetch,
  ) {}

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.f(`${API}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${this.token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'rust-dojo',
        ...(init.body ? { 'content-type': 'application/json' } : {}),
      },
    });
    if (!res.ok) throw new GitHubError(res.status, `GitHub API ${res.status} for ${init.method ?? 'GET'} ${path}`);
    return (await res.json()) as T;
  }

  getUser(): Promise<GitHubUser> {
    return this.api<GitHubUser>('/user');
  }

  /** Find the progress gist among the student's most recent 300 gists. */
  async findProgressGist(): Promise<{ id: string; url: string } | null> {
    for (let page = 1; page <= 3; page++) {
      const gists = await this.api<Gist[]>(`/gists?per_page=100&page=${page}`);
      const hit = gists.find((g) => g.description === GIST_DESCRIPTION && g.files[PROGRESS_FILE]);
      if (hit) return { id: hit.id, url: hit.html_url };
      if (gists.length < 100) break;
    }
    return null;
  }

  /** Returns null when the gist no longer exists (the student deleted it). */
  async getProgress(gistId: string): Promise<{ progress: Progress; url: string } | null> {
    let gist: Gist;
    try {
      gist = await this.api<Gist>(`/gists/${encodeURIComponent(gistId)}`);
    } catch (e) {
      if (e instanceof GitHubError && e.status === 404) return null;
      throw e;
    }
    return { progress: parseProgress(gist.files[PROGRESS_FILE]?.content), url: gist.html_url };
  }

  /** Create or update the gist with the new progress and the passing solution. */
  async saveSolution(args: {
    gistId: string | null;
    lessonId: string;
    code: string;
    progress: Progress;
  }): Promise<{ id: string; url: string }> {
    const files = {
      [PROGRESS_FILE]: { content: JSON.stringify({ version: 1, completed: args.progress }, null, 2) },
      [`solution-${args.lessonId}.rs`]: { content: args.code },
    };
    if (args.gistId) {
      try {
        const g = await this.api<Gist>(`/gists/${encodeURIComponent(args.gistId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ files }),
        });
        return { id: g.id, url: g.html_url };
      } catch (e) {
        if (!(e instanceof GitHubError && e.status === 404)) throw e;
        // deleted by the student: fall through and create a fresh one
      }
    }
    const g = await this.api<Gist>('/gists', {
      method: 'POST',
      body: JSON.stringify({ description: GIST_DESCRIPTION, public: false, files }),
    });
    return { id: g.id, url: g.html_url };
  }
}

export function parseProgress(content: string | undefined): Progress {
  if (!content) return {};
  try {
    const parsed = JSON.parse(content) as { completed?: Record<string, { at?: unknown; xp?: unknown }> };
    const out: Progress = {};
    for (const [id, v] of Object.entries(parsed.completed ?? {})) {
      if (v && typeof v.at === 'string' && typeof v.xp === 'number') out[id] = { at: v.at, xp: v.xp };
    }
    return out;
  } catch {
    return {};
  }
}
