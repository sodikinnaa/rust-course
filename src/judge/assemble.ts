// Builds the Rust program that is actually sent to the code runner.
//
// "tests" lessons are compiled as a library crate: the student's code comes first,
// then the sample/hidden tests are appended inside a private module. Because the
// student's code is first, line numbers in compiler messages that are <= studentLines
// belong to the student, and anything after that is judge code (see diagnostics.ts).
//
// Test functions are renamed to `t<nonce>_sample_1`, `t<nonce>_hidden_2`, ... where the
// nonce is random per run. The student cannot know it, so they cannot forge a
// "test ... ok" line from their own code.

export const JUDGE_MODULE = '__judge';
const TEST_NAME = /\bfn\s+((?:sample|hidden)_\w+)/g;

export interface AssembleInput {
  studentCode: string;
  samples: string;
  /** Empty string when only running the sample tests. */
  hidden: string;
  nonce: string;
}

export interface AssembledTests {
  code: string;
  crateType: 'lib';
  tests: true;
  /** Number of lines that belong to the student (judge code starts after this). */
  studentLines: number;
  /** Test names in execution-report order, e.g. ["sample_1", "hidden_1"]. */
  expected: string[];
}

export function normalizeCode(code: string): string {
  return code.replace(/\r\n?/g, '\n').replace(/\s+$/, '') + '\n';
}

export function countLines(code: string): number {
  let n = 0;
  for (const ch of code) if (ch === '\n') n++;
  return n;
}

export function extractTestNames(source: string): string[] {
  const names: string[] = [];
  for (const m of source.matchAll(TEST_NAME)) if (m[1]) names.push(m[1]);
  return names;
}

export function newNonce(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function assembleTests(input: AssembleInput): AssembledTests {
  const student = normalizeCode(input.studentCode);
  const rename = (src: string) =>
    src.replace(TEST_NAME, (_m, name: string) => `fn t${input.nonce}_${name}`);

  const body = [input.samples, input.hidden].filter((s) => s.trim().length > 0).map(rename).join('\n\n');
  const expected = [...extractTestNames(input.samples), ...extractTestNames(input.hidden)];

  const code =
    `${student}\n` +
    `#[cfg(test)]\n` +
    `mod ${JUDGE_MODULE} {\n` +
    `    #![allow(warnings)]\n` +
    `    use super::*;\n\n` +
    `${body}\n` +
    `}\n`;

  return { code, crateType: 'lib', tests: true, studentLines: countLines(student), expected };
}
