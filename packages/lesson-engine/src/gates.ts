import { ALL_LESSONS, CAMPAIGN_MIGRATION, getLesson } from "./catalog.js";

/** Minimal progress shape for unlock checks (avoids hard dep on @fls/progress). */
export interface ProgressLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  lessons: Record<string, { status: string } | any>;
  disclaimerAcceptedVersion?: string | null;
  schemaVersion?: number;
}

export function isPassed(progress: ProgressLike | null | undefined, lessonId: string): boolean {
  return progress?.lessons?.[lessonId]?.status === "passed";
}

export function isChallenge(lessonId: string): boolean {
  const lesson = getLesson(lessonId);
  return Boolean(lesson?.challenge || lessonId.endsWith("-CH") || lessonId.endsWith("-PROF"));
}

/**
 * Grandfather: if player already flew M1 before M0 existed, treat M0 as optional.
 * Also true when any new or legacy M1 lesson is passed.
 */
export function hasGrandfatheredM1(progress: ProgressLike | null | undefined): boolean {
  if (!progress) return false;
  return Object.keys(progress.lessons).some(
    (id) => (id.startsWith("M1-") || id === "M1-A" || id === "M1-B" || id === "M1-C") && isPassed(progress, id),
  );
}

export function isModuleComplete(progress: ProgressLike | null | undefined, moduleId: string): boolean {
  const required = ALL_LESSONS.filter(
    (l) => l.moduleId === moduleId && l.kind !== "sandbox" && !isChallenge(l.id),
  );
  if (required.length === 0) return false;
  return required.every((l) => isPassed(progress, l.id));
}

export function isLessonUnlocked(progress: ProgressLike | null | undefined, lessonId: string): boolean {
  const lesson = getLesson(lessonId);
  if (!lesson) return false;

  if (lesson.kind === "sandbox") {
    if (lesson.requiresAny?.some((id) => isPassed(progress, id))) return true;
    if (lesson.requires && isPassed(progress, lesson.requires)) return true;
    return false;
  }

  if (!lesson.requires && !lesson.requiresAny?.length) return true;

  if (lesson.moduleId === "M1" && hasGrandfatheredM1(progress) && (lessonId === "M1-A" || lessonId === "M1-L01")) {
    return true;
  }

  if (lesson.requiresAny?.length) {
    if (lesson.requiresAny.some((id) => isPassed(progress, id))) return true;
  }

  if (lesson.requires) {
    return isPassed(progress, lesson.requires);
  }

  return true;
}

export function nextRecommendedLesson(progress: ProgressLike | null | undefined): string {
  for (const l of ALL_LESSONS) {
    if (l.kind === "sandbox") continue;
    if (isChallenge(l.id)) continue;
    if (l.moduleId === "M0" && hasGrandfatheredM1(progress)) continue;
    if (isModuleComplete(progress, l.moduleId)) continue;
    if (!isPassed(progress, l.id) && isLessonUnlocked(progress, l.id)) {
      return l.id;
    }
  }
  if (isLessonUnlocked(progress, "SB-practice-area")) return "SB-practice-area";
  return "M0-A";
}

function ruleSatisfied(
  lessons: ProgressLike["lessons"],
  rule: { allOf?: string[]; anyOf?: string[] },
): boolean {
  if (rule.anyOf?.some((id) => lessons[id]?.status === "passed")) return true;
  if (rule.allOf?.length && rule.allOf.every((id) => lessons[id]?.status === "passed")) return true;
  return false;
}

/** Map a v1 (M0-L01…) save onto the 12-round campaign. Idempotent. */
export function migrateCampaignLessons<T extends ProgressLike>(progress: T): T {
  const lessons = { ...progress.lessons };
  let changed = false;
  for (const [newId, rule] of Object.entries(CAMPAIGN_MIGRATION)) {
    if (lessons[newId]?.status === "passed") continue;
    if (!ruleSatisfied(lessons, rule)) continue;
    const source = [...(rule.anyOf ?? []), ...(rule.allOf ?? [])].find((id) => lessons[id]?.status === "passed");
    const src = source ? lessons[source] : undefined;
    lessons[newId] = {
      lessonId: newId,
      status: "passed",
      score: typeof src?.score === "number" ? src.score : 85,
      completedAt: src?.completedAt ?? new Date().toISOString(),
    };
    changed = true;
  }
  if (!changed && (progress.schemaVersion ?? 1) >= 2) return progress;
  return { ...progress, lessons, schemaVersion: 2 };
}
