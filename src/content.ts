import type { Bundle, ServerLesson } from './content-types';
import bundle from './generated/content.json';
import type { CourseResponse, LessonMeta, LessonResponse } from './shared';

const data = bundle as unknown as Bundle;

export function getLesson(id: string): ServerLesson | undefined {
  return Object.hasOwn(data.lessons, id) ? data.lessons[id] : undefined;
}

function meta(l: ServerLesson): LessonMeta {
  return { id: l.id, title: l.title, summary: l.summary, kind: l.kind, difficulty: l.difficulty, xp: l.xp };
}

export function courseResponse(): CourseResponse {
  const modules = data.course.modules.map((m) => ({
    id: m.id,
    title: m.title,
    lessons: m.lessonIds.flatMap((id) => {
      const l = getLesson(id);
      return l ? [meta(l)] : [];
    }),
  }));
  const totalXp = modules.reduce((sum, m) => sum + m.lessons.reduce((s, l) => s + l.xp, 0), 0);
  return { title: data.course.title, tagline: data.course.tagline, totalXp, modules };
}

/**
 * The ONLY place a ServerLesson becomes a client payload.
 * It copies fields explicitly (an allow-list), so `hidden` and `expectedStdout` can never leak
 * just because someone added a field to ServerLesson.
 */
export function lessonResponse(l: ServerLesson): LessonResponse {
  return {
    ...meta(l),
    html: l.html,
    starter: l.starter,
    hints: l.hints,
    samplesHtml: l.samplesHtml,
    counts: l.counts,
  };
}
