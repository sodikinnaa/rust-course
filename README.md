# Rust Dojo

An interactive Rust course in the style of HackerRank. Students read a short lesson, write Rust in the browser, press **Run** to check the sample tests and **Submit** to run the hidden ones. Passing lessons fill a belt-shaped progress bar.

It runs entirely on a **Cloudflare Worker**. **GitHub** provides sign-in, the lesson content, the place where each student's progress and solutions live, and the CI/CD pipeline that builds and deploys the app.

```
                  git push                         ┌────────────────────────────────┐
  you ──────────────────────────► GitHub repo ───► │ GitHub Actions                 │
  (lessons are Markdown + Rust)   content/, src/   │  typecheck, tests,             │
                                                   │  rustc checks every lesson,    │
                                                   │  build, wrangler deploy        │
                                                   └───────────────┬────────────────┘
                                                                   ▼
  student's browser ◄──── static app + JSON API ──── Cloudflare Worker ──── Rust Playground
   editor, Run/Submit                                 the judge:             compiles and runs
        │                                             hidden tests,          the assembled program
        │ "Sign in with GitHub" (OAuth)               verdicts, redaction
        ▼
   GitHub: login + a secret gist holding progress.json and solution-<lesson>.rs
```

## How it works

| Part | What it does |
| --- | --- |
| `content/` | Course outline and lessons: Markdown text, starter code, a reference solution, sample tests (shown to students) and hidden tests. Pushing a change to GitHub is how you publish a lesson. |
| `scripts/build-content.ts` | Validates `content/` strictly and bundles it into the Worker. Hidden tests live only inside the Worker. |
| `src/judge/` | The judge. Builds the program (student code + tests), sends it to a runner, parses the `cargo test` output, decides the verdict. |
| `src/index.ts` | The Worker: JSON API (`/api/course`, `/api/lessons/:id`, `/api/run`, `/api/submit`, `/api/me`, `/api/auth/*`) and static assets. |
| `src/github.ts`, `src/auth.ts` | GitHub OAuth, an encrypted stateless session cookie, and progress stored in a secret gist in the student's own account. There is no database to run. |
| `web/` | The browser app (vanilla TypeScript, CodeMirror 6). Bundled by esbuild into `public/`. |
| `.github/workflows/ci.yml` | Verify on every push and pull request, deploy on `main`. |

### Where Rust actually runs

A Worker cannot run `rustc`. The Worker is the **judge**: it owns the hidden tests, assembles the program, and interprets the result. The compile-and-run step is delegated to a **runner** (`src/judge/runner.ts`). The default runner is the public [Rust Playground](https://play.rust-lang.org) (`POST /execute`).

> **Read this before a public launch.** The Playground is a free public service with its own rate limits and no uptime promise. It is a fine backend for a prototype, a workshop or a small class. For anything bigger, implement the two-line `Runner` interface on a sandbox you control (for example a Cloudflare Container running `cargo test`) and pass it to `createApp({ runner })` in `src/index.ts`. Nothing else changes.

### What the judge protects

- **Hidden tests never reach the browser.** `lessonResponse()` in `src/content.ts` copies an explicit allow-list of fields, and a test fails if any hidden source appears in an API response.
- **Failing hidden tests say nothing**, only "Hidden test 3: FAILED". Failing sample tests show the assertion message.
- **Compile errors are filtered.** When a student's function has the wrong signature, rustc reports the error inside the hidden test code and prints it. The judge replaces any error that points into judge code with one generic hint, and removes `help:` sections that point into the standard library.
- **Results cannot be forged.** Test functions are renamed with a random per-run nonce, and only result lines carrying that nonce count. Printing `test ... ok` from student code does nothing.
- State-changing requests must be same-origin, bodies are size-limited, and runs are rate-limited per user or IP (best effort, in memory).

## Run it locally

Requirements: Node 22+, and (for lesson validation) a Rust toolchain.

```bash
npm install

# 1. Create a GitHub OAuth App for local development:
#    GitHub > Settings > Developer settings > OAuth Apps > New OAuth App
#    Homepage URL:      http://localhost:8787
#    Callback URL:      http://localhost:8787/api/auth/callback
cp .dev.vars.example .dev.vars      # then fill in the client id, secret and a random SESSION_SECRET

# 2. Build and start
npm run dev                         # http://localhost:8787
```

Without `.dev.vars` the course still works for guests (progress is kept in the browser); only "Sign in with GitHub" is disabled.

| Command | What it does |
| --- | --- |
| `npm run dev` | Build everything and start `wrangler dev` |
| `npm run build` | Bundle lessons into the Worker and the browser app into `public/` |
| `npm run typecheck` | TypeScript for the Worker and the browser app |
| `npm test` | Unit and integration tests (judge, redaction, sessions, GitHub flow with a fake GitHub) |
| `npm run validate:content` | For every lesson: `solution.rs` must be accepted, `starter.rs` must not. Uses your local `rustc`. |
| `npm run validate:playground` | The same check, but through the real Playground, exactly like production |
| `npm run deploy` | Build and `wrangler deploy` from your machine |

## Deploy

### 1. First deploy, from your machine

```bash
npx wrangler login
npm run deploy                      # creates the Worker "rust-dojo" and prints its URL
```

### 2. GitHub OAuth App for production

Create a second OAuth App (GitHub > Settings > Developer settings > OAuth Apps) with:

- Homepage URL: your Worker URL, e.g. `https://rust-dojo.<your-subdomain>.workers.dev`
- Authorization callback URL: `https://rust-dojo.<your-subdomain>.workers.dev/api/auth/callback`

Then store its credentials as Worker secrets. Secrets survive later deploys.

```bash
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET       # paste the output of: openssl rand -base64 32
```

The app asks GitHub for the `gist` scope and nothing else. It uses it to create one **secret gist** per student and update it when they pass a lesson. (A secret gist is unlisted, not access-controlled: anyone who has the link can read it. Students can delete the gist at any time and the app recreates it on the next pass.)

### 3. CI/CD from GitHub

Push this folder to a GitHub repository, then add two **repository secrets** (Settings > Secrets and variables > Actions):

| Secret | Where to get it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard > My Profile > API Tokens > Create Token > template **Edit Cloudflare Workers** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard > Workers & Pages (shown in the sidebar) |

From then on:

- A **pull request** runs typecheck, tests, lesson validation with real `rustc`, and the build.
- A **push to `main`** runs the same checks and, if they pass, deploys.
- Until both secrets exist, the deploy job is skipped with a notice instead of failing, so the checks still show green.

To require a human approval before each deploy, add required reviewers to the `production` environment in the repository settings.

## Writing a lesson

Add a folder under `content/lessons/<id>/` and list the id in `content/course.json`. Publishing is a commit.

```
content/lessons/my-lesson/
  lesson.md       front matter + the lesson text (Markdown)
  starter.rs      what the student sees first
  solution.rs     your reference solution (never shipped, used by CI)
  samples.rs      sample tests, shown to students and run by "Run"
  hidden.rs       hidden tests, run only by "Submit"
```

`lesson.md` front matter:

```yaml
---
title: Loops
summary: Repeat work with for, while and ranges.
kind: tests            # "tests" (function lessons) or "stdout" (the program must print the expected text)
difficulty: easy       # easy = 10 XP, medium = 20, hard = 30 (override with xp: 15)
hints:
  - 'First hint, with `inline code`.'
---
```

Rules, all enforced by the build:

- A `tests` lesson is compiled as a library: students write `pub fn ...` items and no `main`. Tests are ordinary `#[test]` functions named `sample_*` in `samples.rs` and `hidden_*` in `hidden.rs`. They can use helpers defined in `samples.rs` and everything the student wrote (`use super::*` is added for you).
- A `stdout` lesson has `starter.rs`, `solution.rs` and `expected.txt` instead of the two test files.
- Keep lines in code blocks under about 55 characters so they do not scroll.
- Lessons use only the standard library.

Run `npm run validate:content` before you push. CI runs it too.

## Good to know

- **Progress for guests** lives in `localStorage`. After signing in, the account's gist is the source of truth; guest progress is not merged automatically.
- **The rate limiter is per Worker instance.** For hard limits, add a Cloudflare Rate Limiting rule in front of `/api/run` and `/api/submit`.
- **Editions and toolchain:** the Playground runs stable Rust with edition 2024. `scripts/validate-content.ts` uses the same edition locally.
- **Concurrent submissions** from the same student read-modify-write the same gist; the last write wins. That is fine for a person doing one lesson at a time.
