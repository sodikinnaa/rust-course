import { beforeEach, describe, expect, it } from 'vitest';
import { openSession, sealSession, type Session } from '../src/auth';
import type { Bundle } from '../src/content-types';
import { lessonResponse } from '../src/content';
import bundle from '../src/generated/content.json';
import { createApp, type Env } from '../src/index';
import type { MeResponse, SubmitResponse } from '../src/shared';
import { fakeTestRunner } from './helpers';

const lessons = (bundle as unknown as Bundle).lessons;
const ORIGIN = 'https://dojo.example';
const SECRET = 'test-secret-test-secret-test-secret!';

const env: Env = {
  ASSETS: { fetch: async () => new Response('asset') } as unknown as Fetcher,
  GITHUB_CLIENT_ID: 'cid',
  GITHUB_CLIENT_SECRET: 'csecret',
  SESSION_SECRET: SECRET,
};

// ---- an in-memory GitHub -------------------------------------------------------------------

interface FakeGist {
  id: string;
  html_url: string;
  description: string;
  files: Record<string, { content: string }>;
}

function fakeGitHub(opts: { tokenValid?: boolean } = {}) {
  const gists = new Map<string, FakeGist>();
  const log: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = init?.method ?? 'GET';
    log.push(`${method} ${url.pathname}`);
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

    if (url.host === 'github.com' && url.pathname === '/login/oauth/access_token') {
      const body = JSON.parse(String(init?.body)) as { code: string };
      return body.code === 'good-code' ? json({ access_token: 'gho_faketoken' }) : json({ error: 'bad_verification_code' });
    }
    const auth = new Headers(init?.headers).get('authorization');
    if (opts.tokenValid === false || auth !== 'Bearer gho_faketoken') return json({ message: 'Bad credentials' }, 401);
    if (url.pathname === '/user') return json({ login: 'octocat', name: 'Octo Cat', avatar_url: 'https://avatars.githubusercontent.com/u/1' });
    if (url.pathname === '/gists' && method === 'GET') return json([...gists.values()]);
    if (url.pathname === '/gists' && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as { description: string; public: boolean; files: FakeGist['files'] };
      expect(body.public).toBe(false);
      const id = `gist${gists.size + 1}`;
      const g: FakeGist = { id, html_url: `https://gist.github.com/octocat/${id}`, description: body.description, files: body.files };
      gists.set(id, g);
      return json(g, 201);
    }
    const m = /^\/gists\/(\w+)$/.exec(url.pathname);
    const gist = m?.[1] ? gists.get(m[1]) : undefined;
    if (!gist) return json({ message: 'Not Found' }, 404);
    if (method === 'GET') return json(gist);
    if (method === 'PATCH') {
      const body = JSON.parse(String(init?.body)) as { files: FakeGist['files'] };
      Object.assign(gist.files, body.files);
      return json(gist);
    }
    return json({ message: 'unsupported' }, 400);
  };
  return { gists, log, fetchImpl };
}

// ---- helpers --------------------------------------------------------------------------------

function cookieFrom(res: Response, name: string): string | undefined {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(';');
    if (pair?.startsWith(`${name}=`)) return pair;
  }
  return undefined;
}

const post = (path: string, body: unknown, cookie?: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, ...(cookie ? { cookie } : {}), ...headers },
    body: JSON.stringify(body),
  });

async function loginAs(app: ReturnType<typeof createApp>): Promise<string> {
  const start = await app.fetch(new Request(`${ORIGIN}/api/auth/login`), env);
  const state = cookieFrom(start, 'rd_state') as string;
  const stateValue = state.split('=')[1];
  const cb = await app.fetch(
    new Request(`${ORIGIN}/api/auth/callback?code=good-code&state=${stateValue}`, { headers: { cookie: state } }),
    env,
  );
  expect(cb.status).toBe(302);
  expect(cb.headers.get('location')).toBe('/');
  return cookieFrom(cb, 'rd_session') as string;
}

// ---- tests ----------------------------------------------------------------------------------

describe('public content API', () => {
  const app = createApp({ runner: fakeTestRunner() });

  it('serves the course outline', async () => {
    const res = await app.fetch(new Request(`${ORIGIN}/api/course`), env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { modules: { lessons: { id: string }[] }[]; totalXp: number };
    expect(body.modules.flatMap((m) => m.lessons).length).toBe(Object.keys(lessons).length);
    expect(body.totalXp).toBeGreaterThan(0);
  });

  it('never exposes hidden tests or expected output in any lesson payload', async () => {
    for (const lesson of Object.values(lessons)) {
      const res = await app.fetch(new Request(`${ORIGIN}/api/lessons/${lesson.id}`), env);
      expect(res.status).toBe(200);
      const text = await res.text();
      const payload = JSON.parse(text) as Record<string, unknown>;
      expect(payload).not.toHaveProperty('hidden');
      expect(payload).not.toHaveProperty('expectedStdout');
      expect(text).not.toContain('fn hidden_');
      expect(text).not.toContain('#[test]\\nfn hidden');
      if (lesson.hidden) {
        // no non-trivial line of the hidden tests appears anywhere in the response
        for (const line of lesson.hidden.split('\n').map((l) => l.trim()).filter((l) => l.length > 25)) {
          expect(text).not.toContain(JSON.stringify(line).slice(1, -1));
        }
      }
      // and the allow-list function itself returns no extra keys
      expect(Object.keys(lessonResponse(lesson)).sort()).toEqual(
        ['counts', 'difficulty', 'hints', 'html', 'id', 'kind', 'samplesHtml', 'starter', 'summary', 'title', 'xp'].sort(),
      );
    }
  });

  it('404s for unknown or malformed lesson ids', async () => {
    for (const id of ['nope', '..%2F..%2Fetc', '__proto__', 'A_B']) {
      const res = await app.fetch(new Request(`${ORIGIN}/api/lessons/${id}`), env);
      expect(res.status).toBe(404);
    }
  });

  it('falls through to static assets for non-API paths', async () => {
    const res = await app.fetch(new Request(`${ORIGIN}/some/page`), env);
    expect(await res.text()).toBe('asset');
  });
});

describe('POST /api/run and /api/submit', () => {
  let runner: ReturnType<typeof fakeTestRunner>;
  let app: ReturnType<typeof createApp>;
  beforeEach(() => {
    runner = fakeTestRunner();
    app = createApp({ runner });
  });

  it('validates the request', async () => {
    expect((await app.fetch(post('/api/run', { lessonId: 'loops' }), env)).status).toBe(400);
    expect((await app.fetch(post('/api/run', { lessonId: 'loops', code: '' }), env)).status).toBe(400);
    expect((await app.fetch(post('/api/run', { lessonId: 'nope', code: 'x' }), env)).status).toBe(404);
    expect((await app.fetch(post('/api/run', { lessonId: 'loops', code: 'x'.repeat(20_001) }), env)).status).toBe(413);
    const notJson = new Request(`${ORIGIN}/api/run`, { method: 'POST', headers: { origin: ORIGIN }, body: 'nope' });
    expect((await app.fetch(notJson, env)).status).toBe(400);
  });

  it('rejects cross-origin posts', async () => {
    const res = await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'x' }, undefined, { origin: 'https://evil.example' }), env);
    expect(res.status).toBe(403);
    expect(runner.calls).toHaveLength(0);
  });

  it('lets guests run and submit but saves nothing', async () => {
    const res = await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'pub fn f() {}' }), env);
    const body = (await res.json()) as SubmitResponse;
    expect(body.result.verdict).toBe('accepted');
    expect(body.saved).toBeNull();
  });

  it('rate-limits a burst from one client', async () => {
    let last = 200;
    for (let i = 0; i < 21; i++) {
      last = (await app.fetch(post('/api/run', { lessonId: 'loops', code: 'x' }, undefined, { 'cf-connecting-ip': '1.2.3.4' }), env)).status;
    }
    expect(last).toBe(429);
    const other = await app.fetch(post('/api/run', { lessonId: 'loops', code: 'x' }, undefined, { 'cf-connecting-ip': '5.6.7.8' }), env);
    expect(other.status).toBe(200);
  });
});

describe('GitHub login and progress', () => {
  it('redirects to GitHub with a state cookie, requesting only the gist scope', async () => {
    const app = createApp({ runner: fakeTestRunner(), fetchImpl: fakeGitHub().fetchImpl });
    const res = await app.fetch(new Request(`${ORIGIN}/api/auth/login`), env);
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get('location') as string);
    expect(to.origin + to.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(to.searchParams.get('client_id')).toBe('cid');
    expect(to.searchParams.get('scope')).toBe('gist');
    expect(to.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/callback`);
    const state = cookieFrom(res, 'rd_state');
    expect(state?.split('=')[1]).toBe(to.searchParams.get('state'));
    expect(res.headers.getSetCookie().join(';')).toMatch(/HttpOnly/);
  });

  it('reports 503 when login is not configured', async () => {
    const app = createApp({ runner: fakeTestRunner() });
    const res = await app.fetch(new Request(`${ORIGIN}/api/auth/login`), { ...env, GITHUB_CLIENT_ID: undefined });
    expect(res.status).toBe(503);
  });

  it('rejects a callback whose state does not match the cookie', async () => {
    const app = createApp({ runner: fakeTestRunner(), fetchImpl: fakeGitHub().fetchImpl });
    const res = await app.fetch(
      new Request(`${ORIGIN}/api/auth/callback?code=good-code&state=attacker`, { headers: { cookie: 'rd_state=legit' } }),
      env,
    );
    expect(res.headers.get('location')).toBe('/?login=failed');
    expect(cookieFrom(res, 'rd_session')).toBeUndefined();
  });

  it('rejects a callback when GitHub refuses the code', async () => {
    const app = createApp({ runner: fakeTestRunner(), fetchImpl: fakeGitHub().fetchImpl });
    const res = await app.fetch(
      new Request(`${ORIGIN}/api/auth/callback?code=bad&state=s1`, { headers: { cookie: 'rd_state=s1' } }),
      env,
    );
    expect(res.headers.get('location')).toBe('/?login=failed');
  });

  it('logs in, stores progress in a secret gist on submit, and reads it back', async () => {
    const gh = fakeGitHub();
    const app = createApp({ runner: fakeTestRunner(), fetchImpl: gh.fetchImpl });
    const session = await loginAs(app);

    const me0 = (await (await app.fetch(new Request(`${ORIGIN}/api/me`, { headers: { cookie: session } }), env)).json()) as MeResponse;
    expect(me0.user?.login).toBe('octocat');
    expect(me0.progress).toEqual({});

    // first accepted submission creates the gist
    const sub = await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'pub fn sum_of_multiples() {}' }, session), env);
    const body = (await sub.json()) as SubmitResponse;
    expect(body.result.verdict).toBe('accepted');
    expect(body.saved).toBe(true);
    expect(body.progress?.['loops']?.xp).toBe(lessons['loops']?.xp);
    const gist = [...gh.gists.values()][0] as FakeGist;
    expect(Object.keys(gist.files).sort()).toEqual(['progress.json', 'solution-loops.rs']);
    expect(gist.files['solution-loops.rs']?.content).toBe('pub fn sum_of_multiples() {}');

    // the cookie now remembers the gist id, so the next submit updates instead of searching/creating
    const session2 = cookieFrom(sub, 'rd_session') ?? session;
    const sub2 = await app.fetch(post('/api/submit', { lessonId: 'control-flow', code: 'pub fn fizzbuzz() {}' }, session2), env);
    expect(((await sub2.json()) as SubmitResponse).saved).toBe(true);
    expect(gh.gists.size).toBe(1);
    expect(Object.keys(gist.files).sort()).toEqual(['progress.json', 'solution-control-flow.rs', 'solution-loops.rs']);

    const me1 = (await (await app.fetch(new Request(`${ORIGIN}/api/me`, { headers: { cookie: cookieFrom(sub2, 'rd_session') ?? session2 } }), env)).json()) as MeResponse;
    expect(Object.keys(me1.progress).sort()).toEqual(['control-flow', 'loops']);
    expect(me1.gistUrl).toBe(gist.html_url);
  });

  it('keeps the original completion date and XP when a lesson is solved again', async () => {
    const gh = fakeGitHub();
    let t = Date.parse('2026-01-01T00:00:00Z');
    const app = createApp({ runner: fakeTestRunner(), fetchImpl: gh.fetchImpl, now: () => t });
    let session = await loginAs(app);
    const first = await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'v1' }, session), env);
    session = cookieFrom(first, 'rd_session') ?? session;
    t += 86_400_000;
    const again = (await (await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'v2' }, session), env)).json()) as SubmitResponse;
    expect(again.progress?.['loops']?.at).toBe('2026-01-01T00:00:00.000Z');
    expect([...gh.gists.values()][0]?.files['solution-loops.rs']?.content).toBe('v2');
  });

  it('does not save failing submissions', async () => {
    const gh = fakeGitHub();
    const app = createApp({ runner: fakeTestRunner((n) => (n === 'hidden_1' ? 'FAILED' : 'ok')), fetchImpl: gh.fetchImpl });
    const session = await loginAs(app);
    const body = (await (await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'x' }, session), env)).json()) as SubmitResponse;
    expect(body.result.verdict).toBe('wrong_answer');
    expect(body.saved).toBeNull();
    expect(gh.gists.size).toBe(0);
  });

  it('recreates the gist if the student deleted it', async () => {
    const gh = fakeGitHub();
    const app = createApp({ runner: fakeTestRunner(), fetchImpl: gh.fetchImpl });
    let session = await loginAs(app);
    const first = await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'a' }, session), env);
    session = cookieFrom(first, 'rd_session') ?? session;
    gh.gists.clear(); // student deletes the gist on github.com
    const again = (await (await app.fetch(post('/api/submit', { lessonId: 'loops', code: 'b' }, session), env)).json()) as SubmitResponse;
    expect(again.saved).toBe(true);
    expect(gh.gists.size).toBe(1);
  });

  it('treats a revoked GitHub token as logged out', async () => {
    const good = createApp({ runner: fakeTestRunner(), fetchImpl: fakeGitHub().fetchImpl });
    const session = await loginAs(good);
    const revoked = createApp({ runner: fakeTestRunner(), fetchImpl: fakeGitHub({ tokenValid: false }).fetchImpl });
    const res = await revoked.fetch(new Request(`${ORIGIN}/api/me`, { headers: { cookie: session } }), env);
    expect(((await res.json()) as MeResponse).user).toBeNull();
    expect(res.headers.getSetCookie().join(';')).toMatch(/rd_session=;.*Max-Age=0/);
  });

  it('logs out by clearing the cookie (and refuses cross-origin logout)', async () => {
    const app = createApp({ runner: fakeTestRunner(), fetchImpl: fakeGitHub().fetchImpl });
    expect((await app.fetch(post('/api/auth/logout', {}, undefined, { origin: 'https://evil.example' }), env)).status).toBe(403);
    const res = await app.fetch(post('/api/auth/logout', {}), env);
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().join(';')).toMatch(/rd_session=;.*Max-Age=0/);
  });
});

describe('sealed sessions', () => {
  const session: Session = { token: 'gho_x', login: 'octocat', name: null, avatarUrl: 'u', gistId: null, gistChecked: false, exp: Date.now() + 60_000 };

  it('round-trips and does not expose the token in the cookie', async () => {
    const sealed = await sealSession(session, SECRET);
    expect(sealed).not.toContain('gho_x');
    expect(await openSession(sealed, SECRET)).toEqual(session);
  });

  it('rejects tampering, a wrong secret, expiry and garbage', async () => {
    const sealed = await sealSession(session, SECRET);
    const tampered = sealed.slice(0, -3) + (sealed.endsWith('AAA') ? 'BBB' : 'AAA');
    expect(await openSession(tampered, SECRET)).toBeNull();
    expect(await openSession(sealed, 'another-secret-another-secret-123')).toBeNull();
    expect(await openSession(sealed, SECRET, session.exp + 1)).toBeNull();
    expect(await openSession('garbage', SECRET)).toBeNull();
    expect(await openSession(undefined, SECRET)).toBeNull();
    expect(await openSession(sealed, undefined)).toBeNull();
  });
});
