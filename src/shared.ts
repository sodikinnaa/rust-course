// Types shared by the Worker (src/) and the browser app (web/).
// Keep this file dependency-free so both tsconfigs can include it.

export type LessonKind = 'tests' | 'stdout';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface LessonMeta {
  id: string;
  title: string;
  summary: string;
  kind: LessonKind;
  difficulty: Difficulty;
  xp: number;
}

export interface CourseModule {
  id: string;
  title: string;
  lessons: LessonMeta[];
}

export interface CourseResponse {
  title: string;
  tagline: string;
  totalXp: number;
  modules: CourseModule[];
}

export interface LessonResponse extends LessonMeta {
  html: string;
  starter: string;
  hints: string[];
  /** Syntax-highlighted HTML of the *visible* sample tests (never the hidden ones). */
  samplesHtml: string | null;
  counts: { sample: number; hidden: number };
}

export type Verdict =
  | 'accepted' // every test passed / output matched
  | 'ran' // program ran fine (stdout lessons, Run button)
  | 'wrong_answer' // at least one test failed / output differs
  | 'compile_error'
  | 'runtime_error'
  | 'time_limit'
  | 'service_error'; // the code runner is unavailable

export interface CaseResult {
  label: string;
  kind: 'sample' | 'hidden';
  passed: boolean;
  /** Only ever set for sample cases. Hidden cases never explain themselves. */
  message?: string;
}

export interface JudgeResult {
  verdict: Verdict;
  mode: 'run' | 'submit';
  cases: CaseResult[];
  stdout?: string;
  stderr?: string;
  note?: string;
  durationMs: number;
}

export interface ProgressEntry {
  at: string;
  xp: number;
}
export type Progress = Record<string, ProgressEntry>;

export interface SubmitResponse {
  result: JudgeResult;
  /** true = saved to the student's GitHub gist, false = tried and failed, null = not applicable. */
  saved: boolean | null;
  saveError?: string;
  /** Updated progress map when the solution was saved to the student's gist. */
  progress?: Progress;
}

export interface MeResponse {
  user: { login: string; name: string | null; avatarUrl: string } | null;
  progress: Progress;
  gistUrl: string | null;
}

export interface ApiError {
  error: string;
}
