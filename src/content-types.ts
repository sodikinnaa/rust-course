import type { Difficulty, LessonKind } from './shared';

/** A lesson as the Worker sees it: includes secrets (hidden tests / expected output). */
export interface ServerLesson {
  id: string;
  moduleId: string;
  title: string;
  summary: string;
  kind: LessonKind;
  difficulty: Difficulty;
  xp: number;
  html: string;
  starter: string;
  hints: string[];
  /** Visible sample tests (Rust source). null for stdout lessons. */
  samples: string | null;
  /** Same source, pre-rendered as highlighted HTML for the lesson page. */
  samplesHtml: string | null;
  /** SECRET. Hidden tests (Rust source). null for stdout lessons. */
  hidden: string | null;
  /** SECRET. Expected stdout for stdout lessons. */
  expectedStdout: string | null;
  counts: { sample: number; hidden: number };
}

export interface Bundle {
  course: {
    title: string;
    tagline: string;
    modules: { id: string; title: string; lessonIds: string[] }[];
  };
  lessons: Record<string, ServerLesson>;
}
