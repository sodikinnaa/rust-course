import type {
  CourseResponse,
  JudgeResult,
  LessonMeta,
  LessonResponse,
  MeResponse,
  Progress,
  SubmitResponse,
} from '../../src/shared';
import { ApiFailure, api } from './api';
import { createEditor, type EditorHandle } from './editor';
import { beltFor, colorizeDiagnostics, esc, inlineCode, seconds } from './format';
import './styles.css';

// ------------------------------------------------------------------ state

const GUEST_KEY = 'rd:progress:v1';
const LAST_KEY = 'rd:last';
const codeKey = (id: string) => `rd:code:${id}`;

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage can be unavailable (private mode); the app still works */
    }
  },
};

function loadGuest(): Progress {
  try {
    const parsed = JSON.parse(store.get(GUEST_KEY) ?? '{}') as Progress;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface LastRun {
  lessonId: string;
  mode: 'run' | 'submit';
  result: JudgeResult;
  saved: boolean | null;
  saveError?: string;
}

const state = {
  course: null as CourseResponse | null,
  lessons: new Map<string, LessonResponse>(),
  currentId: '',
  me: { user: null, progress: {}, gistUrl: null } as MeResponse,
  guest: loadGuest(),
  busy: false,
  hintsShown: new Map<string, number>(),
  last: null as LastRun | null,
  error: null as string | null,
};

const progress = (): Progress => (state.me.user ? state.me.progress : state.guest);
const isDone = (id: string) => Object.hasOwn(progress(), id);

// ------------------------------------------------------------------ course helpers

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function flatLessons(): LessonMeta[] {
  return state.course?.modules.flatMap((m) => m.lessons) ?? [];
}
function moduleIndexOf(id: string): number {
  return state.course?.modules.findIndex((m) => m.lessons.some((l) => l.id === id)) ?? 0;
}
function nextLessonId(id: string): string | null {
  const all = flatLessons();
  const i = all.findIndex((l) => l.id === id);
  return i >= 0 ? (all[i + 1]?.id ?? null) : null;
}
function doneXp(lessons: LessonMeta[]): number {
  return lessons.reduce((sum, l) => sum + (isDone(l.id) ? l.xp : 0), 0);
}

// ------------------------------------------------------------------ DOM

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const app = $('app');
const el = {
  belt: $('belt'),
  xp: $('xp'),
  account: $('account'),
  sidebar: $('sidebar'),
  problem: $('problem'),
  console: $('console'),
  fileName: $('fileName'),
  run: $<HTMLButtonElement>('runBtn'),
  submit: $<HTMLButtonElement>('submitBtn'),
  reset: $<HTMLButtonElement>('resetBtn'),
  menu: $<HTMLButtonElement>('menuBtn'),
  toast: $('toast'),
};

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl';
el.run.title = `Run the sample tests (${mod}+Enter)`;
el.submit.title = `Submit for grading (${mod}+Shift+Enter)`;

let toastTimer = 0;
function toast(message: string): void {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.toast.classList.remove('show'), 4800);
}

// ------------------------------------------------------------------ editor

let saveTimer = 0;
const editor: EditorHandle = createEditor($('editor'), {
  onChange(code) {
    window.clearTimeout(saveTimer);
    const id = state.currentId;
    saveTimer = window.setTimeout(() => id && store.set(codeKey(id), code), 300);
  },
  onRun: () => void execute('run'),
  onSubmit: () => void execute('submit'),
});

// ------------------------------------------------------------------ header: belt + account

function buildBelt(): void {
  if (!state.course) return;
  el.belt.innerHTML = '';
  state.course.modules.forEach((m, i) => {
    const xp = m.lessons.reduce((s, l) => s + l.xp, 0);
    const seg = document.createElement('div');
    seg.className = 'belt-seg';
    seg.style.flexGrow = String(xp);
    seg.title = `${beltFor(i).name} belt: ${m.title}`;
    const fill = document.createElement('div');
    fill.className = 'belt-fill';
    fill.style.setProperty('--c', beltFor(i).color);
    fill.dataset.module = m.id;
    seg.append(fill);
    el.belt.append(seg);
  });
}

function updateBelt(): void {
  const course = state.course;
  if (!course) return;
  course.modules.forEach((m) => {
    const total = m.lessons.reduce((s, l) => s + l.xp, 0);
    const fill = el.belt.querySelector<HTMLElement>(`[data-module="${CSS.escape(m.id)}"]`);
    if (fill) fill.style.width = `${total ? (doneXp(m.lessons) / total) * 100 : 0}%`;
  });
  const done = doneXp(flatLessons());
  el.belt.setAttribute('aria-valuenow', String(done));
  el.belt.setAttribute('aria-valuemax', String(course.totalXp));
  // Rank = the highest belt whose module is fully complete.
  let earned = -1;
  course.modules.forEach((m, i) => {
    if (earned === i - 1 && m.lessons.every((l) => isDone(l.id))) earned = i;
  });
  const rank = earned >= 0 ? `${beltFor(earned).name} belt` : 'White belt';
  el.xp.innerHTML = `<strong>${rank}</strong><span>${done} of ${course.totalXp} XP</span>`;
  el.belt.setAttribute('aria-valuetext', `${rank}, ${done} of ${course.totalXp} XP`);
}

const GITHUB_MARK =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';

function renderAccount(): void {
  const user = state.me.user;
  if (!user) {
    el.account.innerHTML = `<a class="btn btn-ink" href="/api/auth/login" aria-label="Sign in with GitHub">${GITHUB_MARK}<span class="label">Sign in with GitHub</span></a>`;
    return;
  }
  el.account.innerHTML = `
    <details class="user-menu">
      <summary aria-label="Account menu for ${esc(user.login)}"><img src="${esc(user.avatarUrl)}" alt="" width="28" height="28" /><span class="label">${esc(user.login)}</span></summary>
      <div class="user-pop">
        ${state.me.gistUrl ? `<a href="${esc(state.me.gistUrl)}" target="_blank" rel="noopener noreferrer">Open my progress gist</a>` : '<a href="https://gist.github.com" target="_blank" rel="noopener noreferrer">Your gist appears after your first pass</a>'}
        <button type="button" id="logoutBtn">Sign out</button>
      </div>
    </details>`;
  $('logoutBtn').addEventListener('click', async () => {
    try {
      await api.logout();
    } catch {
      /* the cookie is cleared server-side; if the request failed we still reset the UI */
    }
    state.me = { user: null, progress: {}, gistUrl: null };
    renderAll();
    toast('Signed out. Progress on this device is kept.');
  });
}

// ------------------------------------------------------------------ sidebar

function renderSidebar(): void {
  const course = state.course;
  if (!course) return;
  let n = 0;
  const modules = course.modules
    .map((m, i) => {
      const belt = beltFor(i);
      const done = m.lessons.filter((l) => isDone(l.id)).length;
      const items = m.lessons
        .map((l) => {
          n++;
          return `
          <button type="button" class="lesson-btn ${isDone(l.id) ? 'is-done' : ''}" data-lesson="${esc(l.id)}"
            style="--c:${belt.color}" ${l.id === state.currentId ? 'aria-current="true"' : ''}
            title="${esc(l.summary)}">
            <span class="num" aria-hidden="true">${String(n).padStart(2, '0')}</span>
            <span>${esc(l.title)}<span class="sr-only">${isDone(l.id) ? ' (completed)' : ''}</span></span>
          </button>`;
        })
        .join('');
      return `
        <section class="mod">
          <h2 class="mod-head" style="--c:${belt.color}">
            <span class="swatch" aria-hidden="true"></span>${esc(m.title)}
            <span class="count">${done} of ${m.lessons.length}</span>
          </h2>
          ${items}
        </section>`;
    })
    .join('');

  const note = state.me.user
    ? ''
    : `<p class="side-note">Your progress is saved in this browser. <a href="/api/auth/login">Sign in with GitHub</a> to keep it, with your solutions, in a secret gist.</p>`;
  el.sidebar.innerHTML = modules + note;
}

// ------------------------------------------------------------------ problem panel

function renderProblem(lesson: LessonResponse | null): void {
  if (!lesson) {
    el.problem.innerHTML = state.error
      ? `<p>${esc(state.error)}</p>`
      : '<p class="skeleton">Loading the lesson…</p>';
    return;
  }
  const samples = lesson.samplesHtml
    ? `<details class="section samples" open>
         <summary>Sample tests</summary>
         <p class="muted">Run checks your code against these. Submit also runs ${lesson.counts.hidden} hidden tests.</p>
         ${lesson.samplesHtml}
       </details>`
    : '';
  const hints = lesson.hints.length
    ? `<section class="section" id="hints">${renderHints(lesson)}</section>`
    : '';

  const all = flatLessons();
  const index = all.findIndex((l) => l.id === lesson.id) + 1;
  const mod = state.course?.modules[moduleIndexOf(lesson.id)];
  const checks = lesson.kind === 'tests' ? `${lesson.counts.sample + lesson.counts.hidden} tests` : 'checks the output';
  el.problem.innerHTML = `
    <p class="kicker">Lesson ${index} of ${all.length}${mod ? `, ${esc(mod.title)}` : ''}. ${esc(cap(lesson.difficulty))}, ${lesson.xp} XP, ${checks}.</p>
    <h1>${esc(lesson.title)}</h1>
    <p class="lead">${esc(lesson.summary)}</p>
    <div class="prose">${lesson.html}</div>
    ${samples}
    ${hints}`;
  el.problem.scrollTop = 0;
}

function renderHints(lesson: LessonResponse): string {
  const shown = state.hintsShown.get(lesson.id) ?? 0;
  const list = lesson.hints
    .slice(0, shown)
    .map((h) => `<li>${inlineCode(esc(h))}</li>`)
    .join('');
  const left = lesson.hints.length - shown;
  const more = left
    ? `<p class="hint-more"><button type="button" class="link-btn" id="hintBtn">${shown === 0 ? 'Show a hint' : 'Show the next hint'}</button> ${left === 1 ? '1 left' : `${left} left`}</p>`
    : '';
  return `<h2>Stuck?</h2>
    ${list ? `<ol class="hint-list">${list}</ol>` : ''}
    ${more}`;
}

// ------------------------------------------------------------------ console

function renderConsole(): void {
  const lesson = state.lessons.get(state.currentId);
  if (state.busy) {
    el.console.innerHTML = '<p class="working">Compiling and running…</p>';
    return;
  }
  if (state.error && !state.last) {
    el.console.innerHTML = `<div class="verdict bad"><h3>Something went wrong</h3></div><p class="console-empty">${esc(state.error)}</p>`;
    return;
  }
  const last = state.last;
  if (!last || last.lessonId !== state.currentId || !lesson) {
    el.console.innerHTML = `<p class="console-empty">${
      lesson?.kind === 'stdout'
        ? 'Run prints what your program outputs. Submit checks it against the expected line.'
        : 'Run checks your code against the sample tests. Submit also runs the hidden ones.'
    } <kbd>${mod}+Enter</kbd> runs, <kbd>${mod}+Shift+Enter</kbd> submits.</p>`;
    return;
  }

  const r = last.result;
  const head = verdictHead(r, lesson);
  let body = '';

  if (r.stderr && (r.verdict === 'compile_error' || r.verdict === 'runtime_error')) {
    body += `<pre class="diag">${colorizeDiagnostics(r.stderr)}</pre>`;
  }
  if (lesson.kind === 'tests') {
    body += casesHtml(r);
  } else if (r.stdout !== undefined) {
    body += `<p class="out-label">Program output</p><pre class="out">${r.stdout ? esc(r.stdout) : '<span style="color:var(--wb-dim)">(nothing was printed)</span>'}</pre>`;
    if (r.stderr && r.verdict !== 'compile_error' && r.verdict !== 'runtime_error') {
      body += `<p class="out-label">Compiler notes</p><pre class="diag">${colorizeDiagnostics(r.stderr)}</pre>`;
    }
  }
  el.console.innerHTML = head + afterAccepted(last, lesson) + body;
  el.console.scrollTop = 0;
}

function verdictHead(r: JudgeResult, lesson: LessonResponse): string {
  const total = r.cases.length;
  const failed = r.cases.filter((c) => !c.passed).length;
  const time = seconds(r.durationMs);
  let cls = 'info';
  let title = '';
  let sub = '';
  switch (r.verdict) {
    case 'accepted':
      cls = 'ok';
      if (r.mode === 'submit') {
        title = 'Accepted';
        sub = lesson.kind === 'stdout' ? `The output matches. ${time}.` : `All ${total} tests passed in ${time}.`;
      } else {
        title = 'Sample tests passed';
        sub = 'Submit to run the hidden tests too.';
      }
      break;
    case 'ran':
      title = 'Program finished';
      sub = `Ran in ${time}.`;
      break;
    case 'wrong_answer':
      cls = 'bad';
      title = r.mode === 'submit' ? 'Not quite' : 'Sample tests failed';
      sub = r.note ?? `${failed} of ${total} tests failed.`;
      break;
    case 'compile_error':
      cls = 'bad';
      title = "Doesn't compile";
      sub = 'Fix the errors below, then run again.';
      break;
    case 'runtime_error':
      cls = 'bad';
      title = 'Crashed while running';
      sub = r.note ?? '';
      break;
    case 'time_limit':
      cls = 'bad';
      title = 'Took too long';
      sub = r.note ?? '';
      break;
    case 'service_error':
      title = 'Code runner unavailable';
      sub = r.note ?? 'Try again in a moment.';
      break;
  }
  return `<div class="verdict ${cls}"><h3>${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
}

/** The results read like `cargo test`, because that is what the student will see for the rest of their Rust life. */
function casesHtml(r: JudgeResult): string {
  if (!r.cases.length) return '';
  const failed = r.cases.filter((c) => !c.passed);
  const passed = r.cases.length - failed.length;
  const lines = r.cases
    .map((c) => `test ${esc(c.label)} ... <span class="${c.passed ? 'ok' : 'fail'}">${c.passed ? 'ok' : 'FAILED'}</span>`)
    .join('\n');
  const details = failed.filter((c) => c.message);
  const detailText = details.length
    ? `\n\n<span class="dim">failures:</span>\n` + details.map((c) => `\n---- ${esc(c.label)} ----\n${esc(c.message ?? '')}`).join('\n')
    : '';
  const summary = `\n\n<span class="dim">test result:</span> <span class="${failed.length ? 'fail' : 'ok'}">${failed.length ? 'FAILED' : 'ok'}</span>. ${passed} passed; ${failed.length} failed`;
  return `<pre class="cargo"><span class="dim">running ${r.cases.length} ${r.cases.length === 1 ? 'test' : 'tests'}</span>\n${lines}${detailText}${summary}</pre>`;
}

function afterAccepted(last: LastRun, lesson: LessonResponse): string {
  if (last.mode !== 'submit' || last.result.verdict !== 'accepted') return '';
  const next = nextLessonId(lesson.id);
  const nextBtn = next ? `<button type="button" class="btn btn-primary" id="nextBtn">Next lesson</button>` : '';
  let note: string;
  if (state.me.user) {
    if (last.saved) {
      note = state.me.gistUrl
        ? `<p>Saved to your <a href="${esc(state.me.gistUrl)}" target="_blank" rel="noopener noreferrer">GitHub gist</a>.</p>`
        : '<p>Saved to your GitHub gist.</p>';
    } else {
      note = `<p class="warn">${esc(last.saveError ?? "This solution wasn't saved to GitHub. Submit again to retry.")}</p>`;
    }
  } else {
    note = '<p>Saved in this browser. <a href="/api/auth/login">Sign in with GitHub</a> to keep it in your account.</p>';
  }
  return `<div class="after">${nextBtn}${note}</div>`;
}

// ------------------------------------------------------------------ actions

function setBusy(busy: boolean): void {
  state.busy = busy;
  el.run.disabled = busy;
  el.submit.disabled = busy;
  el.console.setAttribute('aria-busy', String(busy));
}

async function execute(mode: 'run' | 'submit'): Promise<void> {
  const lesson = state.lessons.get(state.currentId);
  if (!lesson || state.busy) return;
  const code = editor.getCode();
  window.clearTimeout(saveTimer);
  store.set(codeKey(lesson.id), code);

  state.error = null;
  state.last = null;
  setBusy(true);
  renderConsole();
  if (app.dataset.view === 'task') setView('code');

  try {
    const res: SubmitResponse = await (mode === 'run' ? api.run : api.submit)(lesson.id, code);
    state.last = { lessonId: lesson.id, mode, result: res.result, saved: res.saved, saveError: res.saveError };
    if (mode === 'submit' && res.result.verdict === 'accepted') recordCompletion(lesson, res);
  } catch (err) {
    state.error = err instanceof ApiFailure ? err.message : 'Something went wrong. Try again.';
  } finally {
    setBusy(false);
    renderConsole();
  }
}

function recordCompletion(lesson: LessonResponse, res: SubmitResponse): void {
  const first = !isDone(lesson.id);
  if (state.me.user) {
    if (res.progress) {
      state.me.progress = res.progress;
    } else if (first) {
      // Saving to GitHub failed: show the win for this session; the console explains it was not saved.
      state.me.progress = { ...state.me.progress, [lesson.id]: { at: new Date().toISOString(), xp: lesson.xp } };
    }
    if (res.saved && !state.me.gistUrl) void refreshMe();
  } else if (first) {
    state.guest = { ...state.guest, [lesson.id]: { at: new Date().toISOString(), xp: lesson.xp } };
    store.set(GUEST_KEY, JSON.stringify(state.guest));
  }
  updateBelt();
  renderSidebar();

  if (!first) return;
  const modIndex = moduleIndexOf(lesson.id);
  const mod = state.course?.modules[modIndex];
  if (mod && mod.lessons.every((l) => isDone(l.id))) {
    toast(`${beltFor(modIndex).name} belt earned. ${mod.title} is complete.`);
  } else {
    toast(`+${lesson.xp} XP`);
  }
}

async function refreshMe(): Promise<void> {
  try {
    const me = await api.me();
    if (me.user) {
      state.me = me;
      renderAccount();
    }
  } catch {
    /* non-fatal */
  }
}

async function selectLesson(id: string, { push = true }: { push?: boolean } = {}): Promise<void> {
  if (!flatLessons().some((l) => l.id === id)) return;
  state.currentId = id;
  state.last = null;
  state.error = null;
  store.set(LAST_KEY, id);
  if (push && location.hash !== `#/lesson/${id}`) history.replaceState(null, '', `#/lesson/${id}`);
  closeNav();
  renderSidebar();
  renderConsole();

  let lesson = state.lessons.get(id) ?? null;
  if (!lesson) {
    renderProblem(null);
    try {
      lesson = await api.lesson(id);
      state.lessons.set(id, lesson);
    } catch (err) {
      if (state.currentId !== id) return;
      state.error = err instanceof ApiFailure ? err.message : 'Could not load this lesson.';
      renderProblem(null);
      renderConsole();
      return;
    }
  }
  if (state.currentId !== id) return; // the student already clicked on to another lesson

  renderProblem(lesson);
  el.fileName.textContent = lesson.kind === 'tests' ? 'src/lib.rs' : 'src/main.rs';
  editor.setCode(store.get(codeKey(id)) ?? lesson.starter, { resetHistory: true });
  renderConsole();
  setView('task');
}

function resetCode(): void {
  const lesson = state.lessons.get(state.currentId);
  if (!lesson) return;
  editor.setCode(lesson.starter);
  store.set(codeKey(lesson.id), lesson.starter);
  toast('Code reset to the starter. Undo brings your version back.');
}

// ------------------------------------------------------------------ small-screen navigation

function setView(view: 'task' | 'code'): void {
  app.dataset.view = view;
  $('tabTask').setAttribute('aria-selected', String(view === 'task'));
  $('tabCode').setAttribute('aria-selected', String(view === 'code'));
}
function closeNav(): void {
  app.classList.remove('nav-open');
  el.menu.setAttribute('aria-expanded', 'false');
}

// ------------------------------------------------------------------ events

document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const lessonBtn = target.closest<HTMLElement>('[data-lesson]');
  if (lessonBtn?.dataset.lesson) return void selectLesson(lessonBtn.dataset.lesson);
  const tab = target.closest<HTMLElement>('.tabs [data-view]');
  if (tab) return setView(tab.dataset.view === 'code' ? 'code' : 'task');
  if (target.closest('#hintBtn')) {
    const lesson = state.lessons.get(state.currentId);
    if (lesson) {
      state.hintsShown.set(lesson.id, (state.hintsShown.get(lesson.id) ?? 0) + 1);
      const box = document.getElementById('hints');
      if (box) box.innerHTML = renderHints(lesson);
    }
    return;
  }
  if (target.closest('#nextBtn')) {
    const next = nextLessonId(state.currentId);
    if (next) void selectLesson(next);
    return;
  }
  // click outside the sidebar drawer closes it; click outside the account menu closes it
  if (app.classList.contains('nav-open') && !target.closest('#sidebar') && !target.closest('#menuBtn')) closeNav();
  const menu = document.querySelector<HTMLDetailsElement>('.user-menu');
  if (menu?.open && !target.closest('.user-menu')) menu.open = false;
});

el.run.addEventListener('click', () => void execute('run'));
el.submit.addEventListener('click', () => void execute('submit'));
el.reset.addEventListener('click', resetCode);
el.menu.addEventListener('click', () => {
  const open = app.classList.toggle('nav-open');
  el.menu.setAttribute('aria-expanded', String(open));
});
window.addEventListener('hashchange', () => {
  const id = /^#\/lesson\/([a-z0-9-]+)$/.exec(location.hash)?.[1];
  if (id && id !== state.currentId) void selectLesson(id, { push: false });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeNav();
});

// ------------------------------------------------------------------ boot

function renderAll(): void {
  renderAccount();
  updateBelt();
  renderSidebar();
  renderConsole();
}

function pickStartLesson(): string {
  const all = flatLessons();
  const fromHash = /^#\/lesson\/([a-z0-9-]+)$/.exec(location.hash)?.[1];
  const last = store.get(LAST_KEY);
  const candidates = [fromHash, last, all.find((l) => !isDone(l.id))?.id, all[0]?.id];
  return candidates.find((id): id is string => !!id && all.some((l) => l.id === id)) ?? '';
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const loginFailed = params.get('login') === 'failed';
  if (loginFailed) history.replaceState(null, '', location.pathname + location.hash);

  try {
    const [course, me] = await Promise.all([api.course(), api.me().catch(() => state.me)]);
    state.course = course;
    state.me = me;
  } catch (err) {
    state.error = err instanceof ApiFailure ? err.message : 'Could not load the course.';
    renderProblem(null);
    return;
  }
  buildBelt();
  renderAll();
  if (loginFailed) toast("GitHub sign-in didn't finish. Try again.");
  const start = pickStartLesson();
  if (start) await selectLesson(start, { push: !!location.hash });
}

void boot();
