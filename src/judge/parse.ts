// Parses libtest output ("test path::name ... ok") into per-case results.

export interface ParsedTests {
  /** key = test name without nonce prefix, e.g. "sample_1" */
  status: Map<string, 'ok' | 'FAILED' | 'ignored'>;
  /** failure output per test (panic message, assertion diff, captured prints) */
  failures: Map<string, string>;
}

export function parseTestOutput(stdout: string, nonce: string): ParsedTests {
  const text = stdout.replace(/\r\n?/g, '\n');
  const status = new Map<string, 'ok' | 'FAILED' | 'ignored'>();
  const failures = new Map<string, string>();

  const line = new RegExp(`^test (?:\\S*::)?t${nonce}_((?:sample|hidden)_\\w+) \\.\\.\\. (ok|FAILED|ignored)\\s*$`, 'gm');
  for (const m of text.matchAll(line)) {
    if (m[1] && m[2]) status.set(m[1], m[2] as 'ok' | 'FAILED' | 'ignored');
  }

  // Failure blocks: "---- path::tNONCE_sample_1 stdout ----" ... until the next block or "failures:"
  const header = new RegExp(`^---- (?:\\S*::)?t${nonce}_((?:sample|hidden)_\\w+) stdout ----$`);
  let name: string | null = null;
  let buf: string[] = [];
  const flush = () => {
    if (name) failures.set(name, cleanFailure(buf));
    name = null;
    buf = [];
  };
  for (const l of text.split('\n')) {
    const h = header.exec(l);
    if (h) {
      flush();
      name = h[1] ?? null;
      continue;
    }
    if (name && (l.startsWith('---- ') || l === 'failures:')) {
      flush();
      continue;
    }
    if (name) buf.push(l);
  }
  flush();

  return { status, failures };
}

function cleanFailure(lines: string[]): string {
  return lines
    .filter((l) => !/^thread '.*' (\(\d+\) )?panicked at .*:?$/.test(l))
    .filter((l) => !l.startsWith('note: run with `RUST_BACKTRACE'))
    .join('\n')
    .trim();
}

/** "sample_empty_input" -> "Sample · empty input", "hidden_3" -> "Hidden test 3" (by index) */
export function labelFor(name: string, hiddenIndex: number): string {
  if (name.startsWith('hidden_')) return `Hidden test ${hiddenIndex}`;
  const rest = name.replace(/^sample_/, '').replace(/_/g, ' ');
  return /^\d+$/.test(rest) ? `Sample test ${rest}` : `Sample · ${rest}`;
}
