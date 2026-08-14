/** Local-only playtest survey — not sent anywhere. */

export type SurveyClarity = "unclear" | "ok" | "clear";

export interface LessonSurvey {
  lessonId: string;
  understood: SurveyClarity;
  at: string;
}

const KEY = "fls-playtest-surveys";

export function loadSurveys(): LessonSurvey[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LessonSurvey[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordSurvey(lessonId: string, understood: SurveyClarity): LessonSurvey[] {
  const next = loadSurveys().filter((s) => s.lessonId !== lessonId);
  next.push({ lessonId, understood, at: new Date().toISOString() });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  return next;
}

export function surveyFor(lessonId: string): LessonSurvey | undefined {
  return loadSurveys().find((s) => s.lessonId === lessonId);
}
