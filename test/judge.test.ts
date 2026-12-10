import { describe, expect, it } from 'vitest';
import type { Bundle, ServerLesson } from '../src/content-types';
import bundle from '../src/generated/content.json';
import { judge } from '../src/judge';
import { assembleTests, extractTestNames, normalizeCode } from '../src/judge/assemble';
import { SIGNATURE_HINT, filterCompileErrors } from '../src/judge/diagnostics';
import { parseTestOutput } from '../src/judge/parse';
import { SIGNATURE_ERROR_STDERR, STDLIB_HELP_STDERR, TYPE_ERROR_STDERR, fakeTestRunner, fixedRunner } from './helpers';

const lessons = (bundle as unknown as Bundle).lessons;
const loops = lessons['loops'] as ServerLesson;
const hello = lessons['hello-rustacean'] as ServerLesson;

describe('assembleTests', () => {
  const asm = assembleTests({
    studentCode: 'pub fn f() -> i32 { 1 }',
    samples: '#[test]\nfn sample_1() { assert_eq!(f(), 1); }',
    hidden: '#[test]\nfn hidden_1() { assert_eq!(f(), 1); }\n#[test]\nfn hidden_2() { assert_eq!(f(), 1); }',
    nonce: 'abc1234567',
  });

  it('puts the student code first and counts its lines', () => {
    expect(asm.code.startsWith('pub fn f() -> i32 { 1 }\n')).toBe(true);
    expect(asm.studentLines).toBe(1);
  });

  it('renames every test with the nonce and lists them in order', () => {
    expect(asm.expected).toEqual(['sample_1', 'hidden_1', 'hidden_2']);
    expect(asm.code).toContain('fn tabc1234567_sample_1');
    expect(asm.code).toContain('fn tabc1234567_hidden_2');
    expect(asm.crateType).toBe('lib');
  });

  it('normalizes line endings and trailing whitespace', () => {
    expect(normalizeCode('a\r\nb  \n\n\n')).toBe('a\nb\n');
  });

  it('omits hidden tests when only running samples', () => {
    const run = assembleTests({ studentCode: 'x', samples: '#[test] fn sample_1() {}', hidden: '', nonce: 'n' });
    expect(run.expected).toEqual(['sample_1']);
    expect(run.code).not.toContain('hidden_');
  });

  it('extractTestNames finds both kinds', () => {
    expect(extractTestNames('fn sample_a() {} fn hidden_b() {} fn helper() {}')).toEqual(['sample_a', 'hidden_b']);
  });
});

describe('filterCompileErrors', () => {
  it('replaces errors that point into judge code with one generic hint (no test source leaks)', () => {
    const out = filterCompileErrors(SIGNATURE_ERROR_STDERR, 1);
    expect(out.redacted).toBe(true);
    expect(out.hasErrors).toBe(true);
    expect(out.text).toBe(SIGNATURE_HINT);
    expect(out.text).not.toContain('assert_eq');
    expect(out.text).not.toContain('t_hidden_1');
    expect(out.text).not.toContain('E0061');
  });

  it("keeps the student's own errors, with rustc's closing pointer", () => {
    const out = filterCompileErrors(TYPE_ERROR_STDERR, 3);
    expect(out.redacted).toBe(false);
    expect(out.text).toContain('error[E0308]: mismatched types');
    expect(out.text).toContain('"oops"');
    expect(out.text).toContain('rustc --explain E0308');
    expect(out.text).not.toContain('could not compile');
  });

  it('does not mistake locations inside the standard library for judge code', () => {
    const stderr =
      "error[E0277]: cannot add `&str` to `i32`\n --> src/lib.rs:2:7\n  |\n2 |     1 + \"a\"\n  |       ^\n  |\n" +
      '  = help: the trait `Add<&str>` is not implemented for `i32`\n' +
      '  = help: the following other types implement trait `Add<Rhs>`:\n' +
      '         --> /rustc/abc123/library/core/src/ops/arith.rs:9999:1\n';
    const out = filterCompileErrors(stderr, 5);
    expect(out.redacted).toBe(false);
    expect(out.text).toContain('E0277');
  });

  it('drops help sections that point into the standard library but keeps useful suggestions', () => {
    const out = filterCompileErrors(STDLIB_HELP_STDERR, 4);
    expect(out.redacted).toBe(false);
    expect(out.text).toContain('error[E0277]: cannot multiply');
    expect(out.text).toContain('= help: the trait');
    expect(out.text).toContain('consider using a floating-point literal');
    expect(out.text).not.toContain('/playground');
    expect(out.text).not.toContain('the following other types implement');
    expect(out.text).not.toContain('const impl Mul');
  });

  it('ignores warnings and cargo chatter', () => {
    const out = filterCompileErrors('   Compiling playground v0.0.1\nwarning: unused variable: `x`\n --> src/lib.rs:1:5\n\n    Finished `test` profile\n', 9);
    expect(out.hasErrors).toBe(false);
    expect(out.text).toBe('');
  });
});

describe('parseTestOutput', () => {
  it('only trusts lines that carry the secret nonce', () => {
    const forged = 'test __judge::tdeadbeef00_hidden_1 ... ok\ntest hidden_1 ... ok\n';
    expect(parseTestOutput(forged, 'abc1234567').status.size).toBe(0);
    expect(parseTestOutput(forged, 'deadbeef00').status.get('hidden_1')).toBe('ok');
  });
});

describe('judge: tests lessons', () => {
  it('accepts when every test passes, and hidden cases carry no detail', async () => {
    const runner = fakeTestRunner();
    const res = await judge(loops, 'pub fn sum_of_multiples(l: u32) -> u32 { 0 }', 'submit', runner);
    expect(res.verdict).toBe('accepted');
    expect(res.cases).toHaveLength(loops.counts.sample + loops.counts.hidden);
    expect(res.cases.every((c) => c.passed)).toBe(true);
    expect(res.cases.filter((c) => c.kind === 'hidden').map((c) => c.label)[0]).toBe('Hidden test 1');
  });

  it('Run executes only the sample tests; Submit adds the hidden ones', async () => {
    const run = fakeTestRunner();
    const runRes = await judge(loops, 'x', 'run', run);
    expect(runRes.cases).toHaveLength(loops.counts.sample);
    expect(run.calls[0]?.code).not.toContain('hidden_');

    const submit = fakeTestRunner();
    await judge(loops, 'x', 'submit', submit);
    expect(submit.calls[0]?.code).toContain('hidden_6');
  });

  it('explains failing sample tests but never hidden ones, and scrubs internal names', async () => {
    const runner = fakeTestRunner((n) => (n === 'sample_2' || n === 'hidden_3' ? 'FAILED' : 'ok'));
    const res = await judge(loops, 'x', 'submit', runner);
    expect(res.verdict).toBe('wrong_answer');

    const sample = res.cases.find((c) => c.label === 'Sample test 2');
    expect(sample?.passed).toBe(false);
    expect(sample?.message).toContain('left: 41');
    expect(sample?.message).not.toContain('thread');
    expect(sample?.message).not.toContain('RUST_BACKTRACE');

    const hidden = res.cases.find((c) => c.label === 'Hidden test 3');
    expect(hidden?.passed).toBe(false);
    expect(hidden?.message).toBeUndefined();
    expect(JSON.stringify(res)).not.toMatch(/__judge|t[0-9a-f]{10}_/);
  });

  it('cannot be fooled by output forged without the nonce', async () => {
    const runner = {
      async run() {
        return {
          kind: 'completed' as const,
          success: true,
          exitDetail: 'Exited with status 0',
          stdout: 'test __judge::tAAAAAAAAAA_sample_1 ... ok\ntest sample_1 ... ok\ntest result: ok. 99 passed; 0 failed\n',
          stderr: '',
        };
      },
    };
    const res = await judge(loops, 'x', 'submit', runner);
    expect(res.verdict).not.toBe('accepted');
  });

  it('reports a compile error and hides judge code when the signature is wrong', async () => {
    const res = await judge(loops, 'pub fn nope() {}', 'submit', fixedRunner({ kind: 'completed', success: false, exitDetail: 'Exited with status 101', stdout: '', stderr: SIGNATURE_ERROR_STDERR }));
    // The captured fixture assumes a 1-line student program; with a 1-line submission the error is in judge code.
    expect(res.verdict).toBe('compile_error');
    expect(res.stderr).toBe(SIGNATURE_HINT);
  });

  it('maps timeouts and runner outages to their own verdicts', async () => {
    expect((await judge(loops, 'x', 'run', fixedRunner({ kind: 'timeout' }))).verdict).toBe('time_limit');
    const down = await judge(loops, 'x', 'run', fixedRunner({ kind: 'unavailable', message: 'busy' }));
    expect(down.verdict).toBe('service_error');
    expect(down.note).toBe('busy');
  });

  it('flags a crash that stops the tests midway as a runtime error', async () => {
    const stdout = 'running 9 tests\ntest __judge::tFAKE_sample_1 ... ok\n';
    const res = await judge(loops, 'x', 'submit', {
      async run(req) {
        const nonce = /fn t([0-9a-f]{10})_sample_1/.exec(req.code)?.[1];
        return {
          kind: 'completed',
          success: false,
          exitDetail: 'Exited with signal 6',
          stdout: stdout.replace('FAKE', nonce ?? ''),
          stderr: "thread 'x' has overflowed its stack\nfatal runtime error: stack overflow\n",
        };
      },
    });
    expect(res.verdict).toBe('runtime_error');
    expect(res.stderr).toContain('overflowed its stack');
  });
});

describe('judge: stdout lessons', () => {
  const ok = (stdout: string) =>
    fixedRunner({ kind: 'completed', success: true, exitDetail: 'Exited with status 0', stdout, stderr: '' });

  it('accepts matching output regardless of trailing whitespace and CRLF', async () => {
    expect((await judge(hello, 'x', 'submit', ok('Hello, Rustacean!\r\n\n'))).verdict).toBe('accepted');
  });

  it('rejects different output but does not echo the expected text', async () => {
    const res = await judge(hello, 'x', 'submit', ok('Hello, World!\n'));
    expect(res.verdict).toBe('wrong_answer');
    expect(res.stdout).toBe('Hello, World!\n');
  });

  it('Run just shows the output', async () => {
    const res = await judge(hello, 'x', 'run', ok('anything\n'));
    expect(res.verdict).toBe('ran');
    expect(res.stdout).toBe('anything\n');
  });

  it('shows rustc errors in full (there is no hidden code to protect)', async () => {
    const stderr = 'error[E0425]: cannot find value `y` in this scope\n --> src/main.rs:2:5\n  |\n2 |     y\n  |     ^ not found\n';
    const res = await judge(hello, 'x', 'run', fixedRunner({ kind: 'completed', success: false, exitDetail: 'Exited with status 101', stdout: '', stderr }));
    expect(res.verdict).toBe('compile_error');
    expect(res.stderr).toContain('E0425');
  });

  it('distinguishes a runtime panic from a compile error', async () => {
    const stderr = "   Compiling playground v0.0.1\n    Finished `dev` profile\n     Running `target/debug/playground`\nthread 'main' panicked at src/main.rs:2:5:\nboom\nerror: process didn't exit successfully: `target/debug/playground` (exit status: 101)\n";
    const res = await judge(hello, 'x', 'run', fixedRunner({ kind: 'completed', success: false, exitDetail: 'Exited with status 101', stdout: 'partial\n', stderr }));
    expect(res.verdict).toBe('runtime_error');
    expect(res.stderr).toContain('boom');
    expect(res.stderr).not.toContain('Compiling');
  });
});
