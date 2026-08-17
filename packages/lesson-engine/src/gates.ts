import { ALL_LESSONS, getLesson } from "./catalog.js";

/** Minimal progress shape for unlock checks (avoids hard dep on @fls/progress). */
export interface ProgressLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  lessons: Record<string, { status: string } | any>;
  disclaimerAcceptedVersion?: string | null;
}

export function isPassed(progress: ProgressLike | null | undefined, lessonId: string): boolean {
  return progress?.lessons?.[lessonId]?.status === "passed";
}

/**
 * Grandfather: if player already flew M1 before M0 existed, treat M0 as optional.
 * Also unlock M1 if any M1 lesson is passed.
 */
export function hasGrandfatheredM1(progress: ProgressLike | null | undefined): boolean {
  if (!progress) return false;
  return Object.keys(progress.lessons).some((id) => id.startsWith("M1-") && isPassed(progress, id));
}

export function isModuleComplete(progress: ProgressLike | null | undefined, moduleId: string): boolean {
  const lessons = ALL_LESSONS.filter((l) => l.moduleId === moduleId && !l.id.includes("PROF") && l.kind !== "sandbox");
  // Module complete if all non-PROF lessons passed OR PROF passed
  const prof = ALL_LESSONS.find((l) => l.moduleId === moduleId && l.id.endsWith("-PROF"));
  if (prof && isPassed(progress, prof.id)) return true;
  if (lessons.length === 0) return false;
  return lessons.every((l) => isPassed(progress, l.id));
}

export function isLessonUnlocked(progress: ProgressLike | null | undefined, lessonId: string): boolean {
  const lesson = getLesson(lessonId);
  if (!lesson) return false;

  // Sandbox after basic climbs/descents
  if (lessonId === "SB-practice-area") {
    return (
      isPassed(progress, "M1-L04") ||
      isPassed(progress, "M1-L06") ||
      isPassed(progress, "M1-PROF") ||
      isModuleComplete(progress, "M1")
    );
  }
  if (lessonId === "SB-ypjt-circuits") {
    return isPassed(progress, "M3-L01") || isPassed(progress, "M3-PROF") || isModuleComplete(progress, "M3");
  }
  if (lessonId === "SB-hoops-bronze") {
    return (
      isPassed(progress, "M1-L04") ||
      isPassed(progress, "M1-L06") ||
      isPassed(progress, "M1-PROF") ||
      isModuleComplete(progress, "M1")
    );
  }
  if (lessonId === "SB-hoops-silver") {
    return isPassed(progress, "M3-L02") || isPassed(progress, "M3-PROF") || isModuleComplete(progress, "M3");
  }
  if (lessonId === "SB-hoops-gold") {
    return (
      isPassed(progress, "M3-L05") ||
      isPassed(progress, "M3-PROF") ||
      isPassed(progress, "M4-PROF") ||
      isModuleComplete(progress, "M3")
    );
  }

  // First lesson always open
  if (!lesson.requires && !lesson.requiresAny?.length) return true;

  // Grandfather into M1 if they already have M1 progress
  if (lesson.moduleId === "M1" && hasGrandfatheredM1(progress)) {
    if (lessonId === "M1-L01") return true;
    // still sequential within M1 for unpassed lessons
  }

  // Entering M1-L01: need M0 complete/PROF OR grandfather
  if (lessonId === "M1-L01") {
    if (hasGrandfatheredM1(progress)) return true;
    if (isPassed(progress, "M0-PROF")) return true;
    if (isModuleComplete(progress, "M0")) return true;
    // Allow M1-L01 after M0-L05 even without PROF (PROF is optional skip path)
    if (isPassed(progress, "M0-L05")) return true;
    return false;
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
    // Don't send a player back through an earlier module they have already outgrown.
    if (l.moduleId === "M0" && hasGrandfatheredM1(progress)) continue;
    if (isModuleComplete(progress, l.moduleId) && !l.id.endsWith("-PROF")) continue;
    if (!isPassed(progress, l.id) && isLessonUnlocked(progress, l.id)) {
      return l.id;
    }
  }
  if (isLessonUnlocked(progress, "SB-practice-area")) return "SB-practice-area";
  return "M0-L01";
}
