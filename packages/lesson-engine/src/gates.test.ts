import { describe, expect, it } from "vitest";
import {
  isLessonUnlocked,
  isModuleComplete,
  migrateCampaignLessons,
  nextRecommendedLesson,
  type ProgressLike,
} from "./gates.js";

function prog(ids: string[]): ProgressLike {
  const lessons: ProgressLike["lessons"] = {};
  for (const id of ids) lessons[id] = { status: "passed" };
  return { lessons };
}

describe("campaign gates", () => {
  it("unlocks M0-A always", () => {
    expect(isLessonUnlocked({ lessons: {} }, "M0-A")).toBe(true);
  });

  it("locks M0-B until M0-A passed", () => {
    expect(isLessonUnlocked({ lessons: {} }, "M0-B")).toBe(false);
    expect(isLessonUnlocked(prog(["M0-A"]), "M0-B")).toBe(true);
  });

  it("locks M1-A until M0-B passed", () => {
    expect(isLessonUnlocked({ lessons: {} }, "M1-A")).toBe(false);
    expect(isLessonUnlocked(prog(["M0-B"]), "M1-A")).toBe(true);
  });

  it("grandfathers M1 if prior M1 progress exists", () => {
    expect(isLessonUnlocked(prog(["M1-A"]), "M1-A")).toBe(true);
    expect(isLessonUnlocked(prog(["M1-L01"]), "M1-A")).toBe(true);
  });

  it("unlocks sandbox after M1-B", () => {
    expect(isLessonUnlocked(prog(["M1-A"]), "SB-practice-area")).toBe(false);
    expect(isLessonUnlocked(prog(["M1-B"]), "SB-practice-area")).toBe(true);
  });

  it("recommends first incomplete unlocked lesson", () => {
    expect(nextRecommendedLesson({ lessons: {} })).toBe("M0-A");
    expect(nextRecommendedLesson(prog(["M0-A"]))).toBe("M0-B");
  });

  it("locks M2 until Module 1 required rounds are finished", () => {
    expect(isLessonUnlocked(prog(["M1-B"]), "M2-A")).toBe(false);
    expect(isLessonUnlocked(prog(["M1-C"]), "M2-A")).toBe(true);
    expect(isLessonUnlocked(prog(["M1-CH"]), "M2-A")).toBe(true);
  });

  it("does not require the challenge to finish a module", () => {
    expect(isModuleComplete(prog(["M1-A", "M1-B", "M1-C"]), "M1")).toBe(true);
    expect(isLessonUnlocked(prog(["M1-A", "M1-B", "M1-C"]), "M2-A")).toBe(true);
    expect(nextRecommendedLesson(prog(["M1-A", "M1-B", "M1-C"]))).toBe("M2-A");
  });

  it("locks M3 until Module 2 is finished", () => {
    expect(isLessonUnlocked(prog(["M2-A"]), "M3-A")).toBe(false);
    expect(isLessonUnlocked(prog(["M2-B"]), "M3-A")).toBe(true);
  });

  it("locks M4 until a circuit landing synthesis is done", () => {
    expect(isLessonUnlocked(prog(["M3-B"]), "M4-A")).toBe(true);
    expect(isLessonUnlocked(prog(["M3-C"]), "M4-A")).toBe(true);
    expect(isLessonUnlocked(prog(["M3-A"]), "M4-A")).toBe(false);
  });

  it("unlocks circuit sandbox after first pattern lesson", () => {
    expect(isLessonUnlocked(prog(["M1-B"]), "SB-ypjt-circuits")).toBe(false);
    expect(isLessonUnlocked(prog(["M3-A"]), "SB-ypjt-circuits")).toBe(true);
  });

  it("unlocks hoop courses as skill grows", () => {
    expect(isLessonUnlocked(prog(["M1-A"]), "SB-hoops-bronze")).toBe(false);
    expect(isLessonUnlocked(prog(["M1-B"]), "SB-hoops-bronze")).toBe(true);
    expect(isLessonUnlocked(prog(["M1-B"]), "SB-hoops-silver")).toBe(false);
    expect(isLessonUnlocked(prog(["M3-A"]), "SB-hoops-silver")).toBe(true);
    expect(isLessonUnlocked(prog(["M3-A"]), "SB-hoops-gold")).toBe(false);
    expect(isLessonUnlocked(prog(["M3-C"]), "SB-hoops-gold")).toBe(true);
  });

  it("skips challenges when recommending the next required round", () => {
    expect(nextRecommendedLesson(prog(["M0-A", "M0-B", "M1-A", "M1-B", "M1-C"]))).toBe("M2-A");
  });
});

describe("campaign migration", () => {
  it("maps a finished v1 campaign onto the 12 required rounds", () => {
    const old = prog([
      "M0-L01",
      "M0-L02",
      "M0-L03",
      "M0-L04",
      "M0-L05",
      "M0-PROF",
      "M1-L01",
      "M1-L02",
      "M1-L03",
      "M1-L04",
      "M1-L05",
      "M1-L06",
      "M1-PROF",
      "M2-L01",
      "M2-L02",
      "M2-L03",
      "M2-L04",
      "M2-PROF",
      "M3-L01",
      "M3-L02",
      "M3-L03",
      "M3-L04",
      "M3-L05",
      "M3-PROF",
      "M4-L01",
      "M4-L02",
      "M4-L03",
      "M4-L04",
      "M4-PROF",
    ]);
    const next = migrateCampaignLessons(old);
    expect(next.schemaVersion).toBe(2);
    for (const id of ["M0-A", "M0-B", "M1-A", "M1-B", "M1-C", "M2-A", "M2-B", "M3-A", "M3-B", "M3-C", "M4-A", "M4-B"]) {
      expect(next.lessons[id]?.status).toBe("passed");
    }
    expect(next.lessons["M1-CH"]?.status).toBe("passed");
    expect(isModuleComplete(next, "M4")).toBe(true);
  });

  it("maps a module PROF onto every round in that module", () => {
    const next = migrateCampaignLessons(prog(["M1-PROF"]));
    expect(next.lessons["M1-A"]?.status).toBe("passed");
    expect(next.lessons["M1-B"]?.status).toBe("passed");
    expect(next.lessons["M1-C"]?.status).toBe("passed");
    expect(next.lessons["M1-CH"]?.status).toBe("passed");
  });
});
