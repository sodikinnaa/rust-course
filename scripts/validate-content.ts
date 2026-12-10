// Proves that every lesson is actually solvable and actually checks something:
//   - solution.rs must be ACCEPTED (Run and Submit)
//   - starter.rs must NOT be accepted (otherwise the lesson is already "solved")
//
// It goes through the very same judge() the Worker uses, so it also exercises assembly,
// nonce renaming, output parsing and error filtering.
//
//   npm run validate:content                 -> uses the local `rustc` (this is what CI runs)
//   npm run validate:playground              -> uses the public Rust Playground, like production
//   npm run validate:content -- hello-rustacean loops   (only these lessons)

import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServerLesson } from '../src/content-types';
import { judge } from '../src/judge';
import { PlaygroundRunner, type RunRequest, type RunResponse, type Runner } from '../src/judge/runner';
import { buildBundle } from './build-content';

const EDITION = '2024';

class LocalRunner implements Runner {
  async run(req: RunRequest): Promise<RunResponse> {
    const dir = mkdtempSync(join(tmpdir(), 'rust-dojo-'));
    try {
      mkdirSync(join(dir, 'src'));
      const file = join('src', req.crateType === 'lib' ? 'lib.rs' : 'main.rs');
      writeFileSync(join(dir, file), req.code);

      const args = ['--edition', EDITION, '--crate-name', 'playground', file, '-o', 'out'];
      if (req.crateType === 'lib') args.unshift('--crate-type', 'lib');
      if (req.tests) args.unshift('--test');
      const compile = spawnSync('rustc', args, { cwd: dir, encoding: 'utf8', timeout: 60_000 });
      if (compile.error) return { kind: 'unavailable', message: `rustc failed to start: ${compile.error.message}` };
      if (compile.status !== 0) {
        return { kind: 'completed', success: false, exitDetail: 'Compilation failed', stdout: '', stderr: compile.stderr };
      }

      const run = spawnSync(join(dir, 'out'), [], { cwd: dir, encoding: 'utf8', timeout: 20_000, killSignal: 'SIGKILL' });
      if ((run.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') return { kind: 'timeout' };
      return {
        kind: 'completed',
        success: run.status === 0,
        exitDetail: run.status === null ? `Exited with signal ${run.signal}` : `Exited with status ${run.status}`,
        stdout: run.stdout,
        stderr: compile.stderr + run.stderr,
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const args = process.argv.slice(2);
  const usePlayground = args.includes('--playground');
  const only = args.filter((a) => !a.startsWith('--'));
  const runner: Runner = usePlayground ? new PlaygroundRunner({ edition: EDITION }) : new LocalRunner();
  const bundle = buildBundle();

  const lessons = Object.values(bundle.lessons).filter((l) => only.length === 0 || only.includes(l.id));
  if (lessons.length === 0) {
    console.error('No matching lessons.');
    process.exit(2);
  }
  console.log(`Validating ${lessons.length} lesson(s) with ${usePlayground ? 'the Rust Playground' : 'local rustc'} (edition ${EDITION})\n`);

  let failures = 0;
  for (const lesson of lessons) {
    const dir = join('content', 'lessons', lesson.id);
    const solution = readFileSync(join(dir, 'solution.rs'), 'utf8');
    const problems = await check(lesson, solution, runner, usePlayground);
    if (problems.length) failures++;
    console.log(`${problems.length ? 'FAIL' : ' ok '}  ${lesson.id.padEnd(24)} ${problems.length ? '' : `${lesson.counts.sample}+${lesson.counts.hidden} tests`}`);
    for (const p of problems) console.log(`        - ${p}`);
  }

  console.log(failures ? `\n${failures} lesson(s) failed validation.` : '\nAll lessons validated.');
  process.exit(failures ? 1 : 0);
}

async function check(lesson: ServerLesson, solution: string, runner: Runner, polite: boolean): Promise<string[]> {
  const problems: string[] = [];
  const pause = () => (polite ? sleep(700) : Promise.resolve());

  const submitSolution = await judge(lesson, solution, 'submit', runner);
  if (submitSolution.verdict !== 'accepted') {
    problems.push(`solution.rs was not accepted on Submit (verdict: ${submitSolution.verdict})`);
    const failed = submitSolution.cases.filter((c) => !c.passed).map((c) => c.label);
    if (failed.length) problems.push(`failing cases: ${failed.join(', ')}`);
    if (submitSolution.stderr) problems.push(submitSolution.stderr.split('\n').slice(0, 8).join('\n          '));
    if (submitSolution.note) problems.push(submitSolution.note);
  }
  await pause();

  const runSolution = await judge(lesson, solution, 'run', runner);
  const okRun = lesson.kind === 'stdout' ? runSolution.verdict === 'ran' : runSolution.verdict === 'accepted';
  if (!okRun) problems.push(`solution.rs did not pass on Run (verdict: ${runSolution.verdict})`);
  await pause();

  const submitStarter = await judge(lesson, lesson.starter, 'submit', runner);
  if (submitStarter.verdict === 'accepted') problems.push('starter.rs is already accepted: the lesson does not test anything');
  if (submitStarter.verdict === 'service_error') problems.push('code runner unavailable while checking the starter');
  await pause();

  // Leak check: nothing returned for a failing hidden test may carry a message
  if (submitStarter.cases.some((c) => c.kind === 'hidden' && c.message)) problems.push('a hidden case returned a message (would leak test details)');

  return problems;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
