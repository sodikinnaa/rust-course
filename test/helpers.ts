import type { RunRequest, RunResponse, Runner } from '../src/judge/runner';

/** Extracts the per-run nonce and the test names from an assembled program. */
export function inspectAssembled(code: string): { nonce: string | null; names: string[] } {
  const names: string[] = [];
  let nonce: string | null = null;
  for (const m of code.matchAll(/fn t([0-9a-f]{10})_((?:sample|hidden)_\w+)/g)) {
    nonce = m[1] ?? null;
    if (m[2]) names.push(m[2]);
  }
  return { nonce, names };
}

export type TestOutcome = (name: string) => 'ok' | 'FAILED';

/** A fake sandbox that "runs" the libtest program by reading the names out of the assembled code. */
export function fakeTestRunner(outcome: TestOutcome = () => 'ok', stderr = ''): Runner & { calls: RunRequest[] } {
  const calls: RunRequest[] = [];
  return {
    calls,
    async run(req: RunRequest): Promise<RunResponse> {
      calls.push(req);
      if (req.crateType === 'bin') {
        return { kind: 'completed', success: true, exitDetail: 'Exited with status 0', stdout: 'Hello, Rustacean!\n', stderr: '' };
      }
      const { nonce, names } = inspectAssembled(req.code);
      const lines = names.map((n) => `test __judge::t${nonce}_${n} ... ${outcome(n)}`);
      const failed = names.filter((n) => outcome(n) === 'FAILED');
      let out = `\nrunning ${names.length} tests\n${lines.join('\n')}\n`;
      if (failed.length) {
        out += '\nfailures:\n\n';
        for (const n of failed) {
          out +=
            `---- __judge::t${nonce}_${n} stdout ----\n\n` +
            `thread '__judge::t${nonce}_${n}' (7) panicked at src/lib.rs:99:9:\n` +
            `assertion \`left == right\` failed\n  left: 41\n right: 42\n` +
            'note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace\n\n';
        }
        out += 'failures:\n' + failed.map((n) => `    __judge::t${nonce}_${n}`).join('\n') + '\n';
      }
      out += `\ntest result: ${failed.length ? 'FAILED' : 'ok'}. ${names.length - failed.length} passed; ${failed.length} failed\n`;
      return { kind: 'completed', success: failed.length === 0, exitDetail: failed.length ? 'Exited with status 101' : 'Exited with status 0', stdout: out, stderr };
    },
  };
}

export function fixedRunner(resp: RunResponse): Runner {
  return { run: async () => resp };
}

/** Real compile error captured from play.rust-lang.org: a wrong signature, reported *inside the hidden test code*. */
export const SIGNATURE_ERROR_STDERR = `   Compiling playground v0.0.1 (/playground)
error[E0061]: this function takes 1 argument but 2 arguments were supplied
 --> src/lib.rs:6:42
  |
6 |     #[test] fn t_hidden_1() { assert_eq!(add(2, 3), 5); }
  |                                          ^^^    - unexpected argument #2 of type \`{integer}\`
  |
note: function defined here
 --> src/lib.rs:1:8
  |
1 | pub fn add(a: i32) -> i32 { a }
  |        ^^^
help: remove the extra argument
  |
6 -     #[test] fn t_hidden_1() { assert_eq!(add(2, 3), 5); }
6 +     #[test] fn t_hidden_1() { assert_eq!(add(2), 5); }
  |

For more information about this error, try \`rustc --explain E0061\`.
error: could not compile \`playground\` (lib test) due to 1 previous error
`;

export const TYPE_ERROR_STDERR = `   Compiling playground v0.0.1 (/playground)
error[E0308]: mismatched types
 --> src/lib.rs:2:5
  |
1 | pub fn double(x: i32) -> i32 {
  |                          --- expected \`i32\` because of return type
2 |     "oops"
  |     ^^^^^^ expected \`i32\`, found \`&str\`

For more information about this error, try \`rustc --explain E0308\`.
error: could not compile \`playground\` (lib test) due to 1 previous error
`;

/** Real error from the Playground: rustc appends a help section that points into the standard library. */
export const STDLIB_HELP_STDERR = `   Compiling playground v0.0.1 (/playground)
error[E0277]: cannot multiply \`f64\` by \`{integer}\`
 --> src/lib.rs:2:13
  |
2 |     celsius * 9 / 5 + 32.0
  |             ^ no implementation for \`f64 * {integer}\`
  |
  = help: the trait \`Mul<{integer}>\` is not implemented for \`f64\`
help: the following other types implement trait \`Mul<Rhs>\`
 --> /playground/.rustup/toolchains/stable-x86_64-unknown-linux-gnu/lib/rustlib/src/rust/library/core/src/ops/arith.rs:344:9
  |
344 |         const impl Mul for $t {
  |         ^^^^^^^^^^^^^^^^^^^^^^ \`f64\` implements \`Mul\`
  |
  ::: /playground/.rustup/toolchains/stable-x86_64-unknown-linux-gnu/lib/rustlib/src/rust/library/core/src/ops/arith.rs:350:1
help: consider using a floating-point literal by writing it with \`.0\`
  |
2 |     celsius * 9.0 / 5 + 32.0
  |                ++

For more information about this error, try \`rustc --explain E0277\`.
error: could not compile \`playground\` (lib) due to 1 previous error
`;
