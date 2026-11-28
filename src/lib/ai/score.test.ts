import { describe, expect, it } from "vitest";
import { parseScore } from "./score";

const GOOD = {
  scores: { scalability: 7, reliability: 6, data_design: 8, communication: 7 },
  strengths: ["Clear request flow", "Used a cache", "Good naming"],
  improvements: ["No failure handling", "Single database", "No monitoring"],
  summary: "A solid start.",
};

function ok(text: string) {
  const result = parseScore(text);
  if (!result.ok) throw new Error(`should parse, got: ${result.error}`);
  return result.score;
}

const error = (text: string) => {
  const result = parseScore(text);
  if (result.ok) throw new Error("should not parse");
  return result.error;
};

describe("parseScore", () => {
  it("reads the four scores, three good things, three to improve and a summary", () => {
    expect(ok(JSON.stringify(GOOD))).toEqual({
      scores: { scalability: 7, reliability: 6, dataDesign: 8, communication: 7 },
      overall: 7,
      strengths: ["Clear request flow", "Used a cache", "Good naming"],
      improvements: ["No failure handling", "Single database", "No monitoring"],
      summary: "A solid start.",
    });
  });

  it("works out the overall score as the average, to one decimal", () => {
    const score = ok(
      JSON.stringify({
        ...GOOD,
        scores: { scalability: 5, reliability: 6, data_design: 6, communication: 6 },
      }),
    );
    expect(score.overall).toBe(5.8);
  });

  it("copes with a code fence and words round the JSON", () => {
    const wrapped = `Here is the evaluation:\n\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\`\nGood luck!`;
    expect(ok(wrapped).scores.scalability).toBe(7);
  });

  it("accepts other spellings of data design", () => {
    for (const key of ["dataDesign", "data design", "Data Design", "data-design"]) {
      const scores = { scalability: 1, reliability: 2, communication: 3, [key]: 9 };
      expect(ok(JSON.stringify({ ...GOOD, scores })).scores.dataDesign).toBe(9);
    }
  });

  it('accepts scores written as text ("7", "7/10") and rounds decimals', () => {
    const scores = { scalability: "7", reliability: "6/10", data_design: 7.6, communication: 6.4 };
    const score = ok(JSON.stringify({ ...GOOD, scores }));
    expect(score.scores).toEqual({
      scalability: 7,
      reliability: 6,
      dataDesign: 8,
      communication: 6,
    });
  });

  it("keeps a score between 0 and 10", () => {
    const scores = { scalability: 14, reliability: -3, data_design: 10, communication: 0 };
    expect(ok(JSON.stringify({ ...GOOD, scores })).scores).toEqual({
      scalability: 10,
      reliability: 0,
      dataDesign: 10,
      communication: 0,
    });
  });

  it("keeps the first three good things and the first three to improve", () => {
    const many = {
      ...GOOD,
      strengths: ["a", "b", "c", "d"],
      improvements: ["1", "2", "3", "4", "5"],
    };
    const score = ok(JSON.stringify(many));
    expect(score.strengths).toEqual(["a", "b", "c"]);
    expect(score.improvements).toEqual(["1", "2", "3"]);
  });

  it("takes fewer than three when that is all there is, and drops empty or odd entries", () => {
    const few = { ...GOOD, strengths: ["  Only one  ", "", 5, null], improvements: ["x", "y"] };
    const score = ok(JSON.stringify(few));
    expect(score.strengths).toEqual(["Only one"]);
    expect(score.improvements).toEqual(["x", "y"]);
  });

  it("does not need a summary", () => {
    expect(ok(JSON.stringify({ ...GOOD, summary: undefined })).summary).toBe("");
  });

  it("keeps long text short", () => {
    const long = { ...GOOD, strengths: ["s".repeat(900), "b", "c"], summary: "m".repeat(2000) };
    const score = ok(JSON.stringify(long));
    expect(score.strengths[0].length).toBeLessThanOrEqual(300);
    expect(score.summary.length).toBeLessThanOrEqual(600);
  });

  it("explains what is missing", () => {
    expect(error("I could not decide.")).toContain("JSON");
    expect(error("{ not json }")).toContain("JSON");
    expect(error(JSON.stringify({ ...GOOD, scores: undefined }))).toContain("scores");
    expect(error(JSON.stringify({ ...GOOD, scores: { scalability: 5 } }))).toContain("reliability");
    expect(
      error(JSON.stringify({ ...GOOD, scores: { ...GOOD.scores, communication: "high" } })),
    ).toContain("communication");
    expect(error(JSON.stringify({ ...GOOD, strengths: [] }))).toContain("strengths");
    expect(error(JSON.stringify({ ...GOOD, improvements: undefined }))).toContain("improvements");
  });

  it("does not take a JSON array or a plain value", () => {
    expect(error("[1,2,3]")).toContain("JSON");
    expect(error('"just text"')).toContain("JSON");
  });
});
