import type { ServerLesson } from '../content-types';
import type { CaseResult, JudgeResult, Verdict } from '../shared';
import { assembleTests, newNonce, normalizeCode } from './assemble';
import { filterCompileErrors, hasCompileErrors, scrubJudgeNames, stripCargoNoise, truncate } from './diagnostics';
import { labelFor, parseTestOutput } from './parse';
import type { Runner } from './runner';

export type JudgeMode = 'run' | 'submit';

const TIME_LIMIT_NOTE =
  'Your program took too long to finish. Look for an infinite loop or a very slow algorithm.';

/**
 * Judge one attempt.
 *  - run:    compile and execute with the *sample* tests only (stdout lessons: just run the program)
 *  - submit: sample + hidden tests (stdout lessons: compare the output)
 */
export async function judge(
  lesson: ServerLesson,
  studentCode: string,
  mode: JudgeMode,
  runner: Runner,
): Promise<JudgeResult> {
  const started = Date.now();
  const result =
    lesson.kind === 'stdout'
      ? await judgeStdout(lesson, studentCode, mode, runner)
      : await judgeTests(lesson, studentCode, mode, runner);
  return { ...result, mode, durationMs: Date.now() - started };
}

type Partial_ = Omit<JudgeResult, 'mode' | 'durationMs'>;

async function judgeTests(lesson: ServerLesson, studentCode: string, mode: JudgeMode, runner: Runner): Promise<Partial_> {
  const nonce = newNonce();
  const asm = assembleTests({
    studentCode,
    samples: lesson.samples ?? '',
    hidden: mode === 'submit' ? (lesson.hidden ?? '') : '',
    nonce,
  });

  const resp = await runner.run({ code: asm.code, crateType: asm.crateType, tests: asm.tests });
  if (resp.kind === 'timeout') return { verdict: 'time_limit', cases: [], note: TIME_LIMIT_NOTE };
  if (resp.kind === 'unavailable') return { verdict: 'service_error', cases: [], note: resp.message };

  const parsed = parseTestOutput(resp.stdout, nonce);

  // Nothing ran at all: compile error, or the process died before the first test finished.
  if (parsed.status.size === 0) {
    const diag = filterCompileErrors(resp.stderr, asm.studentLines);
    if (diag.hasErrors) {
      return { verdict: 'compile_error', cases: [], stderr: truncate(diag.text) };
    }
    return {
      verdict: 'runtime_error',
      cases: [],
      stderr: truncate(scrubJudgeNames(stripCargoNoise(resp.stderr), nonce)),
      note: 'The tests did not run to completion.',
    };
  }

  let hiddenIndex = 0;
  const cases: CaseResult[] = asm.expected.map((name) => {
    const isHidden = name.startsWith('hidden_');
    if (isHidden) hiddenIndex++;
    const status = parsed.status.get(name);
    const passed = status === 'ok';
    const c: CaseResult = { label: labelFor(name, hiddenIndex), kind: isHidden ? 'hidden' : 'sample', passed };
    if (!passed && !isHidden) {
      const raw = parsed.failures.get(name) ?? (status ? '' : 'The program stopped before this test finished.');
      const msg = truncate(scrubJudgeNames(raw, nonce), 1500);
      if (msg) c.message = msg;
    }
    return c;
  });

  const missing = asm.expected.some((n) => !parsed.status.has(n));
  const allPassed = cases.every((c) => c.passed);
  const verdict: Verdict = allPassed ? 'accepted' : missing ? 'runtime_error' : 'wrong_answer';

  const out: Partial_ = { verdict, cases };
  if (missing) {
    out.stderr = truncate(scrubJudgeNames(stripCargoNoise(resp.stderr), nonce));
    out.note = 'The program crashed or stopped before every test could finish.';
  }
  return out;
}

async function judgeStdout(lesson: ServerLesson, studentCode: string, mode: JudgeMode, runner: Runner): Promise<Partial_> {
  const resp = await runner.run({ code: normalizeCode(studentCode), crateType: 'bin', tests: false });
  if (resp.kind === 'timeout') return { verdict: 'time_limit', cases: [], note: TIME_LIMIT_NOTE };
  if (resp.kind === 'unavailable') return { verdict: 'service_error', cases: [], note: resp.message };

  if (!resp.success && hasCompileErrors(resp.stderr)) {
    // No judge code in a stdout program, so nothing needs hiding.
    const diag = filterCompileErrors(resp.stderr, Number.POSITIVE_INFINITY);
    return { verdict: 'compile_error', cases: [], stderr: truncate(diag.text) };
  }

  const stdout = truncate(resp.stdout);
  const stderr = truncate(stripCargoNoise(resp.stderr));

  if (!resp.success) {
    return { verdict: 'runtime_error', cases: [], stdout, stderr, note: resp.exitDetail || undefined };
  }
  if (mode === 'run') return { verdict: 'ran', cases: [], stdout, stderr };

  const same = normalizeOutput(resp.stdout) === normalizeOutput(lesson.expectedStdout ?? '');
  return {
    verdict: same ? 'accepted' : 'wrong_answer',
    cases: [{ label: 'Program output', kind: 'hidden', passed: same }],
    stdout,
    stderr,
    note: same ? undefined : "The output doesn't match exactly. Check spelling, capitalization, punctuation and line breaks.",
  };
}

function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .trim();
}
