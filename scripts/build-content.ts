// Turns content/ (Markdown + Rust files in the GitHub repo) into src/generated/content.json,
// which is bundled into the Worker. This is the "build" half of: git push -> CI -> deploy.
//
// The build is strict on purpose: a broken lesson fails CI instead of reaching students.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import hljs from 'highlight.js/lib/core';
import rust from 'highlight.js/lib/languages/rust';
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import type { Bundle, ServerLesson } from '../src/content-types';
import { extractTestNames } from '../src/judge/assemble';
import type { Difficulty, LessonKind } from '../src/shared';

hljs.registerLanguage('rust', rust);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_XP: Record<Difficulty, number> = { easy: 10, medium: 20, hard: 30 };

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const marked = new Marked(
  markedHighlight({
    langPrefix: 'hljs language-',
    highlight(code, lang) {
      return lang === 'rust' || lang === 'rs' ? hljs.highlight(code, { language: 'rust' }).value : escapeHtml(code);
    },
  }),
);

class ContentError extends Error {}

function read(dir: string, file: string, required: boolean): string | null {
  const p = join(dir, file);
  if (!existsSync(p)) {
    if (required) throw new ContentError(`${dir}: missing ${file}`);
    return null;
  }
  return readFileSync(p, 'utf8');
}

function asString(v: unknown, field: string, where: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new ContentError(`${where}: "${field}" is required`);
  return v.trim();
}

export function buildBundle(root = ROOT): Bundle {
  const contentDir = join(root, 'content');
  const course = JSON.parse(readFileSync(join(contentDir, 'course.json'), 'utf8')) as {
    title: string;
    tagline: string;
    modules: { id: string; title: string; lessons: string[] }[];
  };

  const lessonsDir = join(contentDir, 'lessons');
  const onDisk = new Set(readdirSync(lessonsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name));
  const listed = new Set<string>();
  const lessons: Record<string, ServerLesson> = {};

  for (const mod of course.modules) {
    for (const id of mod.lessons) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) throw new ContentError(`course.json: invalid lesson id "${id}"`);
      if (listed.has(id)) throw new ContentError(`course.json: lesson "${id}" is listed twice`);
      listed.add(id);
      if (!onDisk.has(id)) throw new ContentError(`course.json lists "${id}" but content/lessons/${id}/ does not exist`);
      lessons[id] = buildLesson(join(lessonsDir, id), id, mod.id);
    }
  }
  for (const id of onDisk) {
    if (!listed.has(id)) throw new ContentError(`content/lessons/${id}/ exists but is not listed in course.json`);
  }

  return {
    course: {
      title: course.title,
      tagline: course.tagline,
      modules: course.modules.map((m) => ({ id: m.id, title: m.title, lessonIds: m.lessons })),
    },
    lessons,
  };
}

function buildLesson(dir: string, id: string, moduleId: string): ServerLesson {
  const where = `lesson "${id}"`;
  const parsed = matter(read(dir, 'lesson.md', true) as string);
  const fm = parsed.data as Record<string, unknown>;

  const kind = fm.kind as LessonKind;
  if (kind !== 'tests' && kind !== 'stdout') throw new ContentError(`${where}: kind must be "tests" or "stdout"`);
  const difficulty = fm.difficulty as Difficulty;
  if (!(difficulty in DEFAULT_XP)) throw new ContentError(`${where}: difficulty must be easy, medium or hard`);
  const xp = fm.xp === undefined ? DEFAULT_XP[difficulty] : Number(fm.xp);
  if (!Number.isInteger(xp) || xp <= 0) throw new ContentError(`${where}: xp must be a positive integer`);
  const hints = Array.isArray(fm.hints) ? fm.hints.map((h) => String(h)) : [];

  const starter = read(dir, 'starter.rs', true) as string;
  read(dir, 'solution.rs', true); // required for CI validation, never shipped to the Worker

  let samples: string | null = null;
  let samplesHtml: string | null = null;
  let hidden: string | null = null;
  let expectedStdout: string | null = null;
  let counts = { sample: 0, hidden: 0 };

  if (kind === 'tests') {
    samples = read(dir, 'samples.rs', true) as string;
    hidden = read(dir, 'hidden.rs', true) as string;
    const sampleNames = extractTestNames(samples);
    const hiddenNames = extractTestNames(hidden);
    if (sampleNames.some((n) => !n.startsWith('sample_'))) throw new ContentError(`${where}: samples.rs tests must be named sample_*`);
    if (hiddenNames.some((n) => !n.startsWith('hidden_'))) throw new ContentError(`${where}: hidden.rs tests must be named hidden_*`);
    if (sampleNames.length === 0) throw new ContentError(`${where}: samples.rs needs at least one #[test] fn sample_*`);
    if (hiddenNames.length === 0) throw new ContentError(`${where}: hidden.rs needs at least one #[test] fn hidden_*`);
    const all = [...sampleNames, ...hiddenNames];
    const dup = all.find((n, i) => all.indexOf(n) !== i);
    if (dup) throw new ContentError(`${where}: duplicate test name "${dup}"`);
    // Every #[test] must follow the naming convention, otherwise it would silently never be judged.
    const attrCount = (src: string) => (src.match(/#\[test\]/g) ?? []).length;
    if (attrCount(samples) !== sampleNames.length) throw new ContentError(`${where}: every #[test] in samples.rs must be a "fn sample_*"`);
    if (attrCount(hidden) !== hiddenNames.length) throw new ContentError(`${where}: every #[test] in hidden.rs must be a "fn hidden_*"`);
    counts = { sample: sampleNames.length, hidden: hiddenNames.length };
    samplesHtml = `<pre><code class="hljs language-rust">${hljs.highlight(samples.trim(), { language: 'rust' }).value}</code></pre>`;
  } else {
    expectedStdout = read(dir, 'expected.txt', true) as string;
  }

  return {
    id,
    moduleId,
    title: asString(fm.title, 'title', where),
    summary: asString(fm.summary, 'summary', where),
    kind,
    difficulty,
    xp,
    html: marked.parse(parsed.content, { async: false }) as string,
    starter,
    hints,
    samples,
    samplesHtml,
    hidden,
    expectedStdout,
    counts,
  };
}

function main(): void {
  try {
    const bundle = buildBundle();
    const out = join(ROOT, 'src', 'generated', 'content.json');
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(bundle));
    const lessons = Object.values(bundle.lessons);
    const tests = lessons.reduce((n, l) => n + l.counts.sample + l.counts.hidden, 0);
    console.log(`content: ${lessons.length} lessons, ${tests} tests -> src/generated/content.json`);
  } catch (err) {
    if (err instanceof ContentError) {
      console.error(`content error: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
