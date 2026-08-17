import { describe, expect, it } from "vitest";
import { isLessonUnlocked, nextRecommendedLesson, type ProgressLike } from "./gates.js";

function prog(ids: string[]): ProgressLike {
  const lessons: ProgressLike["lessons"] = {};
  for (const id of ids) lessons[id] = { status: "passed" };
  return { lessons };
}

describe("campaign gates", () => {
  it("unlocks M0-L01 always", () => {
    expect(isLessonUnlocked({ lessons: {} }, "M0-L01")).toBe(true);
  });

  it("locks M0-L02 until M0-L01 passed", () => {
    expect(isLessonUnlocked({ lessons: {} }, "M0-L02")).toBe(false);
    expect(isLessonUnlocked(prog(["M0-L01"]), "M0-L02")).toBe(true);
  });

  it("locks M1-L01 until M0 path complete", () => {
    expect(isLessonUnlocked({ lessons: {} }, "M1-L01")).toBe(false);
    expect(isLessonUnlocked(prog(["M0-L05"]), "M1-L01")).toBe(true);
    expect(isLessonUnlocked(prog(["M0-PROF"]), "M1-L01")).toBe(true);
  });

  it("grandfathers M1 if prior M1 progress exists", () => {
    expect(isLessonUnlocked(prog(["M1-L01"]), "M1-L01")).toBe(true);
    expect(isLessonUnlocked(prog(["M1-L01"]), "M1-L02")).toBe(true);
  });

  it("unlocks sandbox after M1-L04", () => {
    expect(isLessonUnlocked(prog(["M1-L03"]), "SB-practice-area")).toBe(false);
    expect(isLessonUnlocked(prog(["M1-L04"]), "SB-practice-area")).toBe(true);
  });

  it("recommends first incomplete unlocked lesson", () => {
    expect(nextRecommendedLesson({ lessons: {} })).toBe("M0-L01");
    expect(nextRecommendedLesson(prog(["M0-L01"]))).toBe("M0-L02");
  });

  it("locks M2 until Module 1 is finished", () => {
    expect(isLessonUnlocked(prog(["M1-L05"]), "M2-L01")).toBe(false);
    expect(isLessonUnlocked(prog(["M1-L06"]), "M2-L01")).toBe(true);
    expect(isLessonUnlocked(prog(["M1-PROF"]), "M2-L01")).toBe(true);
  });

  it("locks M3 until Module 2 is finished", () => {
    expect(isLessonUnlocked(prog(["M2-L03"]), "M3-L01")).toBe(false);
    expect(isLessonUnlocked(prog(["M2-L04"]), "M3-L01")).toBe(true);
    expect(isLessonUnlocked(prog(["M2-PROF"]), "M3-L01")).toBe(true);
  });

  it("locks M4 until a landing lesson from M3 is done", () => {
    expect(isLessonUnlocked(prog(["M3-L03"]), "M4-L01")).toBe(false);
    expect(isLessonUnlocked(prog(["M3-L04"]), "M4-L01")).toBe(true);
    expect(isLessonUnlocked(prog(["M3-PROF"]), "M4-L01")).toBe(true);
  });

  it("unlocks circuit sandbox after first takeoff lesson", () => {
    expect(isLessonUnlocked(prog(["M1-L04"]), "SB-ypjt-circuits")).toBe(false);
    expect(isLessonUnlocked(prog(["M3-L01"]), "SB-ypjt-circuits")).toBe(true);
  });

  it("unlocks hoop courses as skill grows", () => {
    expect(isLessonUnlocked(prog(["M1-L03"]), "SB-hoops-bronze")).toBe(false);
    expect(isLessonUnlocked(prog(["M1-L04"]), "SB-hoops-bronze")).toBe(true);
    expect(isLessonUnlocked(prog(["M1-L04"]), "SB-hoops-silver")).toBe(false);
    expect(isLessonUnlocked(prog(["M3-L02"]), "SB-hoops-silver")).toBe(true);
    expect(isLessonUnlocked(prog(["M3-L02"]), "SB-hoops-gold")).toBe(false);
    expect(isLessonUnlocked(prog(["M3-L05"]), "SB-hoops-gold")).toBe(true);
  });

  it("recommends M2 after Module 1 is finished", () => {
    expect(
      nextRecommendedLesson(prog(["M1-L01", "M1-L02", "M1-L03", "M1-L04", "M1-L05", "M1-L06", "M1-PROF"])),
    ).toBe("M2-L01");
  });
});
