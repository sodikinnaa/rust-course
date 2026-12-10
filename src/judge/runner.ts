// A Runner executes Rust source somewhere safe and reports what happened.
//
// Cloudflare Workers cannot run `rustc` themselves, so the Worker acts as the *judge*
// (it owns the hidden tests, assembles the program, parses the result, decides the verdict)
// and delegates the actual compile+run to a sandbox behind this interface.
//
// Default: the public Rust Playground. To move to your own sandbox later (for example a
// Cloudflare Container running `cargo test`), implement `Runner` and pass it to createApp().

export interface RunRequest {
  code: string;
  crateType: 'lib' | 'bin';
  tests: boolean;
}

export type RunResponse =
  | { kind: 'completed'; success: boolean; exitDetail: string; stdout: string; stderr: string }
  | { kind: 'timeout' }
  | { kind: 'unavailable'; message: string };

export interface Runner {
  run(req: RunRequest): Promise<RunResponse>;
}

export interface PlaygroundOptions {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  edition?: '2018' | '2021' | '2024';
  timeoutMs?: number;
  userAgent?: string;
}

export class PlaygroundRunner implements Runner {
  private readonly f: typeof fetch;
  private readonly baseUrl: string;
  private readonly edition: string;
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(opts: PlaygroundOptions = {}) {
    this.f = opts.fetchImpl ?? ((input, init) => fetch(input, init));
    this.baseUrl = opts.baseUrl ?? 'https://play.rust-lang.org';
    this.edition = opts.edition ?? '2024';
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    this.userAgent = opts.userAgent ?? 'rust-dojo (educational Rust course; Cloudflare Worker)';
  }

  async run(req: RunRequest): Promise<RunResponse> {
    let res: Response;
    try {
      res = await this.f(`${this.baseUrl}/execute`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': this.userAgent },
        body: JSON.stringify({
          channel: 'stable',
          mode: 'debug',
          edition: this.edition,
          crateType: req.crateType,
          tests: req.tests,
          backtrace: false,
          code: req.code,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name === 'TimeoutError' || name === 'AbortError') return { kind: 'timeout' };
      return { kind: 'unavailable', message: 'Could not reach the code runner.' };
    }

    const raw = await res.text();
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return { kind: 'unavailable', message: `Code runner returned an unexpected response (HTTP ${res.status}).` };
    }

    // The Playground reports sandbox timeouts as {"error": "The operation timed out: deadline has elapsed"}
    if (typeof body.error === 'string') {
      return /timed out|deadline/i.test(body.error)
        ? { kind: 'timeout' }
        : { kind: 'unavailable', message: 'The code runner reported an internal error. Try again in a moment.' };
    }
    if (res.status === 429) return { kind: 'unavailable', message: 'The code runner is busy. Try again in a few seconds.' };
    if (!res.ok || typeof body.stdout !== 'string' || typeof body.stderr !== 'string') {
      return { kind: 'unavailable', message: `Code runner error (HTTP ${res.status}).` };
    }

    return {
      kind: 'completed',
      success: body.success === true,
      exitDetail: typeof body.exitDetail === 'string' ? body.exitDetail : '',
      stdout: body.stdout,
      stderr: body.stderr,
    };
  }
}
