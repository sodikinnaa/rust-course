// Turning raw `cargo test` / rustc output into something safe to show a student.
//
// Problem: when a student's function has the wrong signature, rustc reports the error
// *inside the hidden test code* and prints that code as a snippet. We must never forward
// those snippets. Strategy: split stderr into diagnostics, and replace any diagnostic that
// points into judge code (a line number > studentLines in the crate file) with one generic hint.

const DIAG_START = /^(error|warning)(\[[A-Za-z0-9]+\])?: /;
const CARGO_NOISE = /^\s*(Compiling|Finished|Running|Fresh|Blocking|Downloaded|Updating)\b/;
const GENERIC_ERRORS = [
  'error: could not compile',
  'error: aborting due to',
  'error: test failed',
  "error: process didn't exit successfully",
];
const TRAILER = /^(For more information about|Some errors have detailed explanations)/;
const LOCATION = /^\s*(?:-->|:::)\s+(.+?):(\d+):(\d+)\s*$/;
const CRATE_FILE = /(^|[\\/])src[\\/](lib|main)\.rs$/;

export const SIGNATURE_HINT =
  "Your code doesn't match what the tests expect (for example a function with a different name, " +
  'different parameters or a different return type). Compare your signatures with the starter code and the task description.';

function isGeneric(line: string): boolean {
  return GENERIC_ERRORS.some((g) => line.startsWith(g));
}

interface Block {
  level: 'error' | 'warning';
  lines: string[];
}

function splitBlocks(stderr: string): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;
  for (const line of stderr.replace(/\r\n?/g, '\n').split('\n')) {
    const m = DIAG_START.exec(line);
    if (m) {
      current = { level: m[1] as 'error' | 'warning', lines: [line] };
      blocks.push(current);
    } else if (current && !CARGO_NOISE.test(line) && !TRAILER.test(line)) {
      current.lines.push(line);
    }
  }
  return blocks;
}

function pointsIntoJudgeCode(block: Block, studentLines: number): boolean {
  for (const line of block.lines) {
    const m = LOCATION.exec(line);
    if (!m) continue;
    const [, file, row] = m;
    if (file && CRATE_FILE.test(file) && Number(row) > studentLines) return true;
  }
  return false;
}

/**
 * rustc likes to append sections such as "help: the following other types implement trait ..."
 * that point into the standard library on the sandbox machine. They are noise for a beginner and
 * expose the sandbox's file paths, so drop any help/note section whose first location is not our crate.
 */
function dropExternalSections(lines: string[]): string[] {
  const out: string[] = [];
  let skipping = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^(help|note): /.test(line)) {
      const next = lines.slice(i + 1).find((l) => LOCATION.test(l) || /^(help|note): /.test(l));
      const m = next ? LOCATION.exec(next) : null;
      skipping = !!m && !!m[1] && !CRATE_FILE.test(m[1]);
    }
    if (!skipping) out.push(line);
  }
  return out;
}

export interface FilteredDiagnostics {
  text: string;
  redacted: boolean;
  hasErrors: boolean;
}

/**
 * Keep only compile *errors*. Errors that touch judge code collapse into a single hint.
 * Pass `Infinity` as studentLines when there is no judge code (stdout lessons).
 */
export function filterCompileErrors(stderr: string, studentLines: number): FilteredDiagnostics {
  const kept: string[] = [];
  let redacted = false;
  let hasErrors = false;

  for (const block of splitBlocks(stderr)) {
    if (block.level !== 'error') continue;
    const first = block.lines[0] ?? '';
    if (isGeneric(first)) continue;
    hasErrors = true;
    if (pointsIntoJudgeCode(block, studentLines)) {
      redacted = true;
      continue;
    }
    kept.push(dropExternalSections(block.lines).join('\n').replace(/\s+$/, ''));
  }

  let text = kept.join('\n\n');
  if (redacted) {
    text += (text ? '\n\n' : '') + SIGNATURE_HINT;
  } else if (text) {
    // rustc's closing "For more information about this error..." pointer is only safe
    // to show when nothing was hidden (the error codes could hint at judge code otherwise).
    const trailer = stderr
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .filter((l) => TRAILER.test(l));
    if (trailer.length) text += '\n\n' + trailer.join('\n');
  }
  return { text, redacted, hasErrors };
}

/** True when stderr contains real compile errors (not just cargo's "test failed" chatter). */
export function hasCompileErrors(stderr: string): boolean {
  return splitBlocks(stderr).some((b) => b.level === 'error' && !isGeneric(b.lines[0] ?? ''));
}

/** Remove cargo progress lines and the cargo-generated error trailer; used for runtime stderr. */
export function stripCargoNoise(stderr: string): string {
  return stderr
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => !CARGO_NOISE.test(l) && !isGeneric(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Replace judge-internal names (module + nonce-prefixed test names) in any text shown to students. */
export function scrubJudgeNames(text: string, nonce: string): string {
  return text
    .replace(new RegExp(`t${nonce}_((?:sample|hidden)_\\w+)`, 'g'), '$1')
    .replace(/\b__judge::/g, '');
}

export function truncate(text: string, max = 6000): string {
  return text.length > max ? text.slice(0, max) + '\n… (output truncated)' : text;
}
