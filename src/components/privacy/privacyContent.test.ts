import { describe, expect, it } from "vitest";
import { PRIVACY, PRIVACY_PATH, type PrivacySection } from "./privacyContent";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** All the words of a section, as one string to look in. */
const wordsOf = (section: PrivacySection) =>
  [...(section.paragraphs ?? []), ...(section.items ?? [])].join("\n");

const section = (id: string) => {
  const found = PRIVACY.sections.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`no section "${id}"`);
  return found;
};

describe("the privacy page's words", () => {
  it("lives at /privacy", () => {
    expect(PRIVACY_PATH).toBe("/privacy");
  });

  it("says when it was last changed, in words a person reads and in a form a program reads, and they agree", () => {
    expect(PRIVACY.updatedIso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const [year, month, day] = PRIVACY.updatedIso.split("-").map(Number);
    expect(PRIVACY.updated).toBe(`${day} ${MONTHS[month - 1]} ${year}`);
  });

  it("starts with a short version a person can read in half a minute: no selling, no ads, how to delete", () => {
    expect(PRIVACY.short.length).toBeGreaterThanOrEqual(4);
    expect(PRIVACY.short.length).toBeLessThanOrEqual(7);
    const all = PRIVACY.short.join(" ");
    expect(all).toMatch(/without an account/i);
    expect(all).toMatch(/never sell/i);
    expect(all).toMatch(/no ads/i);
    expect(all).toMatch(/delete/i);
    expect(all).toMatch(/Groq/);
  });

  it("has a section for every part of the project that handles somebody's data", () => {
    expect(PRIVACY.sections.map((candidate) => candidate.id)).toEqual([
      "who",
      "drawing",
      "account",
      "boards",
      "interview",
      "connector",
      "services",
      "browser",
      "delete",
      "children",
      "changes",
      "contact",
    ]);
  });

  it("gives every section a unique anchor, a title and some words, and keeps each paragraph short enough to read", () => {
    const ids = PRIVACY.sections.map((candidate) => candidate.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const candidate of PRIVACY.sections) {
      expect(candidate.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(candidate.title.length).toBeGreaterThan(3);
      expect(wordsOf(candidate).length).toBeGreaterThan(60);
      for (const text of [...(candidate.paragraphs ?? []), ...(candidate.items ?? [])]) {
        expect(text.length).toBeLessThan(520);
      }
    }
  });

  it("says that drawing without an account keeps everything in the browser", () => {
    const words = wordsOf(section("drawing"));
    expect(words).toMatch(/in your browser/i);
    expect(words).toMatch(/no account/i);
    expect(words).toMatch(/Share/);
  });

  it("says exactly what a sign-in brings (name, email, picture), that no password is seen, and the Google rules", () => {
    const words = wordsOf(section("account"));
    expect(words).toMatch(/GitHub/);
    expect(words).toMatch(/Google/);
    expect(words).toMatch(/name/i);
    expect(words).toMatch(/email/i);
    expect(words).toMatch(/picture/i);
    expect(words).toMatch(/never see your password/i);
    expect(words).toMatch(/Gmail|Drive|contacts/i);
    expect(words).toMatch(/Google API Services User Data Policy/);
    expect(words).toMatch(/Limited Use/);
  });

  it("says what is saved for a saved board and what other people in it can see", () => {
    const words = wordsOf(section("boards"));
    expect(words).toMatch(/drawing/i);
    expect(words).toMatch(/role/i);
    expect(words).toMatch(/invite/i);
    expect(words).toMatch(/cursor/i);
    expect(words).toMatch(/30 minutes/);
  });

  it("says what the AI interviewer is sent (the topic, the board's words, the chat) and what it is not (a name or email)", () => {
    const words = wordsOf(section("interview"));
    expect(words).toMatch(/Groq/);
    expect(words).toMatch(/topic/i);
    expect(words).toMatch(/words/i);
    expect(words).toMatch(/replies|chat/i);
    expect(words).toMatch(/not your name or email/i);
    expect(words).toMatch(/not a picture/i);
  });

  it("says what the connector can reach, what it can never do, and what its log keeps", () => {
    const words = wordsOf(section("connector"));
    expect(words).toMatch(/Allow/);
    expect(words).toMatch(/never what was asked or answered/i);
    expect(words).toMatch(/delete/i);
    expect(words).toMatch(/invite/i);
  });

  it("names every service that handles data, and says that nothing is sold or tracked", () => {
    const words = wordsOf(section("services"));
    for (const name of ["Supabase", "Vercel", "Render", "Groq", "GitHub", "Google"]) {
      expect(words).toContain(name);
    }
    expect(words).toMatch(/never sell/i);
    expect(words).toMatch(/no ads/i);
    expect(words).toMatch(/analytics/i);
  });

  it("says what stays in the browser and that no tracking cookies are used", () => {
    const words = wordsOf(section("browser"));
    expect(words).toMatch(/tracking/i);
    expect(words).toMatch(/cookies/i);
    expect(words).toMatch(/theme/i);
    expect(words).toMatch(/sign-in/i);
  });

  it("says how to delete boards and interviews, the account, and how to cut off the sign-in provider", () => {
    const words = wordsOf(section("delete"));
    expect(words).toMatch(/My boards/);
    expect(words).toMatch(/My past interviews/);
    expect(words).toMatch(/account/i);
    expect(words).toMatch(/github\.com\/settings\/applications/);
    expect(words).toMatch(/myaccount\.google\.com\/permissions/);
  });

  it("says who it is not for, and what happens when the page changes", () => {
    expect(wordsOf(section("children"))).toMatch(/13/);
    expect(wordsOf(section("changes"))).toMatch(/date at the top/i);
  });

  it("gives a way to ask a question that does not need an email address: the project's issue page", () => {
    expect(PRIVACY.contact.href).toBe("https://github.com/addyCooks/Make-IT/issues");
    expect(PRIVACY.contact.label.length).toBeGreaterThan(5);
    expect(wordsOf(section("contact"))).toMatch(/private/i);
  });

  it("has no unfinished text", () => {
    const everything = JSON.stringify(PRIVACY);
    expect(everything).not.toMatch(/TODO|lorem|xxx|\[\w[^\]]*\]/i);
  });
});
