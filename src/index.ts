import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  STATE_COOKIE,
  openSession,
  parseCookies,
  randomState,
  safeEqual,
  sealSession,
  serializeCookie,
  type Session,
} from './auth';
import { courseResponse, getLesson, lessonResponse } from './content';
import { GitHubClient, GitHubError, exchangeCodeForToken } from './github';
import { judge, type JudgeMode } from './judge';
import { PlaygroundRunner, type Runner } from './judge/runner';
import { RateLimiter } from './ratelimit';
import type { ApiError, MeResponse, Progress, SubmitResponse } from './shared';

export interface Env {
  ASSETS: Fetcher;
  /** All three are Worker secrets (`wrangler secret put ...`) or live in .dev.vars locally. */
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
}

export interface Deps {
  runner?: Runner;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const MAX_BODY_CHARS = 64_000;
const MAX_CODE_CHARS = 20_000;
const LESSON_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

interface Req {
  request: Request;
  env: Env;
  url: URL;
  secure: boolean;
  session: Session | null;
  cookies: string[];
}

export function createApp(deps: Deps = {}) {
  const runner: Runner = deps.runner ?? new PlaygroundRunner();
  const f: typeof fetch = deps.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = deps.now ?? Date.now;
  const limiter = new RateLimiter(20, 60_000);

  // ---------- small helpers ----------

  function respond(data: unknown, status = 200, r?: Req, headers: Record<string, string> = {}): Response {
    const h = new Headers({
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      ...headers,
    });
    for (const c of r?.cookies ?? []) h.append('set-cookie', c);
    return new Response(JSON.stringify(data), { status, headers: h });
  }

  const fail = (message: string, status: number, r?: Req, headers?: Record<string, string>) =>
    respond({ error: message } satisfies ApiError, status, r, headers);

  function redirect(location: string, r: Req): Response {
    const h = new Headers({ location, 'cache-control': 'no-store' });
    for (const c of r.cookies) h.append('set-cookie', c);
    return new Response(null, { status: 302, headers: h });
  }

  async function persistSession(r: Req, session: Session): Promise<void> {
    r.session = session;
    const sealed = await sealSession(session, r.env.SESSION_SECRET ?? '');
    r.cookies.push(serializeCookie(SESSION_COOKIE, sealed, { maxAge: SESSION_TTL_SECONDS, secure: r.secure }));
  }

  function clearSession(r: Req): void {
    r.session = null;
    r.cookies.push(serializeCookie(SESSION_COOKIE, '', { maxAge: 0, secure: r.secure }));
  }

  function sameOrigin(request: Request, url: URL): boolean {
    const origin = request.headers.get('origin');
    if (origin) return origin === url.origin;
    const site = request.headers.get('sec-fetch-site');
    return !site || site === 'same-origin' || site === 'none';
  }

  async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return null;
    try {
      const v = JSON.parse(text) as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  // ---------- public content ----------

  const handleCourse = () => respond(courseResponse(), 200, undefined, { 'cache-control': 'public, max-age=60' });

  function handleLesson(id: string): Response {
    if (!LESSON_ID.test(id)) return fail('Lesson not found', 404);
    const lesson = getLesson(id);
    if (!lesson) return fail('Lesson not found', 404);
    return respond(lessonResponse(lesson), 200, undefined, { 'cache-control': 'public, max-age=60' });
  }

  // ---------- GitHub login ----------

  function handleLogin(r: Req): Response {
    if (!r.env.GITHUB_CLIENT_ID || !r.env.GITHUB_CLIENT_SECRET || !r.env.SESSION_SECRET) {
      return fail('GitHub login is not configured on this deployment.', 503);
    }
    const state = randomState();
    const authorize = new URL('https://github.com/login/oauth/authorize');
    authorize.searchParams.set('client_id', r.env.GITHUB_CLIENT_ID);
    authorize.searchParams.set('redirect_uri', `${r.url.origin}/api/auth/callback`);
    authorize.searchParams.set('scope', 'gist'); // only needed to read/write the student's progress gist
    authorize.searchParams.set('state', state);
    authorize.searchParams.set('allow_signup', 'true');
    r.cookies.push(serializeCookie(STATE_COOKIE, state, { maxAge: 600, secure: r.secure }));
    return redirect(authorize.toString(), r);
  }

  async function handleCallback(r: Req): Promise<Response> {
    const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret, SESSION_SECRET: secret } = r.env;
    r.cookies.push(serializeCookie(STATE_COOKIE, '', { maxAge: 0, secure: r.secure }));
    if (!clientId || !clientSecret || !secret) return fail('GitHub login is not configured on this deployment.', 503, r);

    const code = r.url.searchParams.get('code');
    const state = r.url.searchParams.get('state');
    const expected = parseCookies(r.request.headers.get('cookie'))[STATE_COOKIE];
    if (!code || !state || !expected || !safeEqual(state, expected)) {
      return redirect('/?login=failed', r);
    }
    try {
      const token = await exchangeCodeForToken(f, {
        clientId,
        clientSecret,
        code,
        redirectUri: `${r.url.origin}/api/auth/callback`,
      });
      const user = await new GitHubClient(token, f).getUser();
      await persistSession(r, {
        token,
        login: user.login,
        name: user.name,
        avatarUrl: user.avatar_url,
        gistId: null,
        gistChecked: false,
        exp: now() + SESSION_TTL_SECONDS * 1000,
      });
      return redirect('/', r);
    } catch (err) {
      console.error('oauth callback failed', err instanceof Error ? err.message : err);
      return redirect('/?login=failed', r);
    }
  }

  function handleLogout(r: Req): Response {
    clearSession(r);
    return respond({ ok: true }, 200, r);
  }

  // ---------- who am I + progress ----------

  async function handleMe(r: Req): Promise<Response> {
    const session = r.session;
    if (!session) return respond({ user: null, progress: {}, gistUrl: null } satisfies MeResponse, 200, r);

    const gh = new GitHubClient(session.token, f);
    let progress: Progress = {};
    let gistUrl: string | null = null;
    try {
      let { gistId, gistChecked } = session;
      if (!gistId && !gistChecked) {
        gistId = (await gh.findProgressGist())?.id ?? null;
        gistChecked = true;
      }
      if (gistId) {
        const got = await gh.getProgress(gistId);
        if (got) {
          progress = got.progress;
          gistUrl = got.url;
        } else {
          gistId = null; // the student deleted the gist; a new one is created on the next pass
        }
      }
      if (gistId !== session.gistId || gistChecked !== session.gistChecked) {
        await persistSession(r, { ...session, gistId, gistChecked });
      }
    } catch (err) {
      if (err instanceof GitHubError && err.status === 401) {
        clearSession(r); // token revoked by the student
        return respond({ user: null, progress: {}, gistUrl: null } satisfies MeResponse, 200, r);
      }
      console.error('me failed', err instanceof Error ? err.message : err);
      // GitHub hiccup: still show who they are, progress just appears empty for now.
    }
    const s = r.session ?? session;
    const body: MeResponse = { user: { login: s.login, name: s.name, avatarUrl: s.avatarUrl }, progress, gistUrl };
    return respond(body, 200, r);
  }

  // ---------- run / submit ----------

  async function saveAccepted(
    r: Req,
    lessonId: string,
    xp: number,
    code: string,
  ): Promise<{ saved: boolean; progress?: Progress; error?: string }> {
    const session = r.session;
    if (!session) return { saved: false };
    const gh = new GitHubClient(session.token, f);
    try {
      let gistId = session.gistId;
      if (!gistId && !session.gistChecked) gistId = (await gh.findProgressGist())?.id ?? null;

      let progress: Progress = {};
      if (gistId) {
        const got = await gh.getProgress(gistId);
        if (got) progress = got.progress;
        else gistId = null;
      }
      progress = { ...progress, [lessonId]: progress[lessonId] ?? { at: new Date(now()).toISOString(), xp } };

      const saved = await gh.saveSolution({ gistId, lessonId, code, progress });
      if (saved.id !== session.gistId || !session.gistChecked) {
        await persistSession(r, { ...session, gistId: saved.id, gistChecked: true });
      }
      return { saved: true, progress };
    } catch (err) {
      if (err instanceof GitHubError && err.status === 401) {
        clearSession(r);
        return { saved: false, error: 'Your GitHub session expired. Sign in again to save your progress.' };
      }
      console.error('save failed', err instanceof Error ? err.message : err);
      return { saved: false, error: 'Your solution passed, but saving it to GitHub failed. Try submitting again.' };
    }
  }

  async function handleJudge(r: Req, mode: JudgeMode): Promise<Response> {
    if (!sameOrigin(r.request, r.url)) return fail('Cross-origin requests are not allowed.', 403, r);

    const body = await readJsonBody(r.request);
    const lessonId = body?.lessonId;
    const code = body?.code;
    if (typeof lessonId !== 'string' || typeof code !== 'string') return fail('Expected JSON {lessonId, code}.', 400, r);
    if (code.length === 0) return fail('Write some code first.', 400, r);
    if (code.length > MAX_CODE_CHARS) return fail(`Code is too long (max ${MAX_CODE_CHARS} characters).`, 413, r);
    const lesson = LESSON_ID.test(lessonId) ? getLesson(lessonId) : undefined;
    if (!lesson) return fail('Lesson not found', 404, r);

    const key = r.session ? `u:${r.session.login}` : `ip:${r.request.headers.get('cf-connecting-ip') ?? 'unknown'}`;
    const rl = limiter.check(key, now());
    if (!rl.ok) {
      return fail('Slow down a little - too many runs in the last minute.', 429, r, { 'retry-after': String(rl.retryAfterSec) });
    }

    const result = await judge(lesson, code, mode, runner);
    const out: SubmitResponse = { result, saved: null };

    if (mode === 'submit' && r.session && result.verdict === 'accepted') {
      const s = await saveAccepted(r, lesson.id, lesson.xp, code);
      out.saved = s.saved;
      if (s.progress) out.progress = s.progress;
      if (s.error) out.saveError = s.error;
    }
    return respond(out, 200, r);
  }

  // ---------- router ----------

  return {
    async fetch(request: Request, env: Env, _ctx?: ExecutionContext): Promise<Response> {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

      const cookieHeader = request.headers.get('cookie');
      const r: Req = {
        request,
        env,
        url,
        secure: url.protocol === 'https:',
        session: await openSession(parseCookies(cookieHeader)[SESSION_COOKIE], env.SESSION_SECRET, now()),
        cookies: [],
      };

      const { pathname } = url;
      const method = request.method;
      try {
        if (method === 'GET') {
          if (pathname === '/api/course') return handleCourse();
          if (pathname.startsWith('/api/lessons/')) return handleLesson(decodeURIComponent(pathname.slice('/api/lessons/'.length)));
          if (pathname === '/api/me') return await handleMe(r);
          if (pathname === '/api/auth/login') return handleLogin(r);
          if (pathname === '/api/auth/callback') return await handleCallback(r);
        } else if (method === 'POST') {
          if (pathname === '/api/run') return await handleJudge(r, 'run');
          if (pathname === '/api/submit') return await handleJudge(r, 'submit');
          if (pathname === '/api/auth/logout') {
            if (!sameOrigin(request, url)) return fail('Cross-origin requests are not allowed.', 403);
            return handleLogout(r);
          }
        }
        return fail('Not found', 404);
      } catch (err) {
        console.error('unhandled error', err instanceof Error ? err.stack : err);
        return fail('Something went wrong on our side.', 500);
      }
    },
  };
}

export default createApp();
