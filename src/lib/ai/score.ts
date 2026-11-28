/** The four things an interview is scored on. */
export const CRITERIA = ["scalability", "reliability", "dataDesign", "communication"] as const;
export type Criterion = (typeof CRITERIA)[number];

/** How the labels read in the screens. */
export const CRITERION_LABELS: Record<Criterion, string> = {
  scalability: "Scalability",
  reliability: "Reliability",
  dataDesign: "Data design",
  communication: "Communication",
};

export interface InterviewScore {
  /** Whole numbers from 0 to 10. */
  scores: Record<Criterion, number>;
  /** The average of the four, to one decimal. */
  overall: number;
  /** What was done well (up to 3). */
  strengths: string[];
  /** What to improve (up to 3). */
  improvements: string[];
  summary: string;
}

export type ScoreParse = { ok: true; score: InterviewScore } | { ok: false; error: string };

const MAX_ITEM = 300;
const MAX_SUMMARY = 600;
const MAX_LIST = 3;

/** "Data design", "data_design" and "dataDesign" are the same word. */
const squash = (key: string) => key.toLowerCase().replace(/[^a-z]/g, "");

function readScore(value: unknown): number | null {
  const number =
    typeof value === "number" ? value : typeof value === "string" ? firstNumber(value) : null;
  if (number === null || !Number.isFinite(number)) return null;
  return Math.min(10, Math.max(0, Math.round(number)));
}

const firstNumber = (text: string): number | null => {
  const match = /-?\d+(?:\.\d+)?/.exec(text);
  return match ? Number(match[0]) : null;
};

function readList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter((item) => item !== "")
    .slice(0, MAX_LIST)
    .map((item) => (item.length > MAX_ITEM ? `${item.slice(0, MAX_ITEM - 1)}…` : item));
}

/**
 * Reads the AI's evaluation: a JSON object with `scores` (scalability, reliability, data design,
 * communication), `strengths`, `improvements` and an optional `summary`. The AI may wrap the JSON in a code
 * fence or in words, may spell "data design" in several ways and may write a score as text ("7/10"); the scores
 * are kept to whole numbers between 0 and 10. When something is missing the error says what, so it can be asked again.
 */
export function parseScore(text: string): ScoreParse {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    return { ok: false, error: "The answer did not contain a JSON object." };
  }
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { ok: false, error: "The answer was not valid JSON." };
  }
  if (typeof data !== "object" || data === null) {
    return { ok: false, error: "The answer was not a JSON object." };
  }
  const record = data as Record<string, unknown>;

  const rawScores = record.scores;
  if (typeof rawScores !== "object" || rawScores === null || Array.isArray(rawScores)) {
    return { ok: false, error: 'The JSON has no "scores" object.' };
  }
  const bySquashedKey = new Map(
    Object.entries(rawScores).map(([key, value]) => [squash(key), value]),
  );
  const scores = {} as Record<Criterion, number>;
  for (const criterion of CRITERIA) {
    const value = readScore(bySquashedKey.get(squash(criterion)));
    if (value === null) {
      return { ok: false, error: `The "scores" object has no usable "${criterion}" score.` };
    }
    scores[criterion] = value;
  }

  const strengths = readList(record.strengths);
  if (strengths.length === 0) {
    return { ok: false, error: 'The JSON has no "strengths" list (it needs at least one).' };
  }
  const improvements = readList(record.improvements);
  if (improvements.length === 0) {
    return { ok: false, error: 'The JSON has no "improvements" list (it needs at least one).' };
  }

  const summary =
    typeof record.summary === "string"
      ? record.summary.replace(/\s+/g, " ").trim().slice(0, MAX_SUMMARY)
      : "";
  const total = CRITERIA.reduce((sum, criterion) => sum + scores[criterion], 0);
  return {
    ok: true,
    score: {
      scores,
      overall: Math.round((total / CRITERIA.length) * 10) / 10,
      strengths,
      improvements,
      summary,
    },
  };
}
