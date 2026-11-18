import { describe, expect, it } from "vitest";
import { buildAiInput } from "@/lib/resume/ai-input";
import { assembleResume } from "@/lib/resume/assemble";
import { fillPage, type FillStep, measureFill } from "@/lib/resume/fill";
import { fitToOnePage } from "@/lib/resume/fit";
import { outputSchema } from "@/lib/resume/output-schema";
import type { ResumeProfile } from "@/lib/resume/profile";
import type { ResumeContent } from "@/lib/resume/stored-schema";
import { verifyEntries, verifySummary } from "@/lib/resume/verify";
import { type ProfileName, profileFromFixture, readAnswer } from "../helpers/resume-profile";

// FR-016a, FR-025a, SC-012, research.md §R14: when the page has room, add
// more of the user's own content, in order, without spilling onto page two.

const NOW = new Date("2026-11-13T12:00:00Z");

function start(profileName: ProfileName, answer: string, edit?: (p: ResumeProfile) => void) {
  const profile = profileFromFixture(profileName);
  edit?.(profile);
  const output = outputSchema.parse(readAnswer(answer));
  const { index } = buildAiInput(profile, "x".repeat(200), NOW);
  const assembled = assembleResume({
    output,
    entries: verifyEntries(output.entries, index).entries,
    summary: verifySummary(output.summary, index).kept,
    index,
    profile,
    now: NOW,
  });
  return { profile, index, ...assembled };
}

/** A fake page: each bullet and entry is a line, courses and skills share lines, a bigger scale adds lines. */
function fakeMeasure(capacity: number) {
  return async (c: ResumeContent) => {
    const entries = [...c.experience, ...c.projects];
    const lines =
      entries.length +
      entries.reduce((n, e) => n + e.bullets.length, 0) +
      Math.ceil(c.education.reduce((n, e) => n + e.courses.length, 0) / 4) +
      Math.ceil(c.skills.reduce((n, g) => n + g.items.length, 0) / 6) +
      (c.layout?.scale ?? 0) * 3;
    return { pages: lines > capacity ? 2 : 1, fill: Math.min(lines / capacity, 1) };
  };
}

const ORDER: FillStep["kind"][] = ["bullet", "entry", "course", "skill", "scale"];

describe("fillPage", () => {
  it("adds unused accomplishments, then left-out entries, then courses, then skills, then a bigger scale", async () => {
    const { content, meta, profile, index } = start("full", "full");
    const result = await fillPage({ content, meta, profile, index, now: NOW, measure: fakeMeasure(60) });
    const kinds = result.added.map((step) => ORDER.indexOf(step.kind));
    expect(kinds).toEqual([...kinds].sort((a, b) => a - b));
    expect(result.added.some((step) => step.kind === "bullet")).toBe(true);
    expect(result.added.some((step) => step.kind === "entry")).toBe(true);
    expect(result.added.some((step) => step.kind === "course")).toBe(true);
  });

  it("adds accomplishments as written in the profile, citing themselves", async () => {
    const { content, meta, profile, index } = start("full", "full");
    const result = await fillPage({ content, meta, profile, index, now: NOW, measure: fakeMeasure(60) });
    const intern = result.content.experience.find((e) => e.heading === "Software Developer Intern");
    const fixed = intern?.bullets.find((b) => b.text === "Fixed 20 accessibility issues found in a WCAG audit");
    expect(fixed?.sources).toEqual([profile.experience[1].accomplishments[3].id]);
  });

  it("adds a left-out entry with at most two accomplishments, in date order", async () => {
    const { content, meta, profile, index } = start("full", "full");
    const result = await fillPage({ content, meta, profile, index, now: NOW, measure: fakeMeasure(60) });
    expect(result.content.experience.map((e) => e.heading)).toEqual(["IT Support Technician", "Software Developer Intern", "Lab Assistant"]);
    expect(result.content.experience[2].bullets.length).toBeLessThanOrEqual(2);
    expect(result.content.projects.map((p) => p.heading)).toEqual(["Study Group Finder", "Home Network Lab", "Expense Splitter"]);
  });

  it("stops once the page is 90% full", async () => {
    const { content, meta, profile, index } = start("full", "full");
    const result = await fillPage({ content, meta, profile, index, now: NOW, measure: fakeMeasure(26) });
    expect(result.fill).toBeGreaterThanOrEqual(0.9);
    expect(result.pageNotFull).toBe(false);
    expect(result.added.some((step) => step.kind === "skill" || step.kind === "scale")).toBe(false);
  });

  it("never spills onto a second page", async () => {
    const { content, meta, profile, index } = start("full", "full");
    const measure = fakeMeasure(30);
    const result = await fillPage({ content, meta, profile, index, now: NOW, measure });
    expect((await measure(result.content)).pages).toBe(1);
  });

  it("skips an accomplishment that fails the checks", async () => {
    const { content, meta, profile, index } = start("student", "clean", (p) => {
      p.experience[0].accomplishments[2].text = "I set up and imaged laptops for new staff";
    });
    const result = await fillPage({ content, meta, profile, index, now: NOW, measure: fakeMeasure(200) });
    const texts = result.content.experience.flatMap((e) => e.bullets.map((b) => b.text));
    expect(texts).not.toContain("I set up and imaged laptops for new staff");
  });

  it("says the page isn't full when the profile runs out", async () => {
    const { content, meta, profile, index } = start("student", "clean");
    const result = await fillPage({ content, meta, profile, index, now: NOW, measure: fakeMeasure(200) });
    expect(result.pageNotFull).toBe(true);
    expect(result.content.layout?.scale).toBe(2);
  });
});

describe("in the real PDF", () => {
  it("measures pages and how full the first page is", async () => {
    const { content, profile } = start("student", "clean");
    const measured = await measureFill(content, profile.contact!);
    expect(measured.pages).toBe(1);
    expect(measured.fill).toBeGreaterThan(0.2);
    expect(measured.fill).toBeLessThan(1);
  }, 30_000);

  it("fills a rich profile's page to at least 90% on one page (SC-012)", async () => {
    const { content, meta, profile, index } = start("full", "full");
    const contact = profile.contact!;
    const measure = (c: ResumeContent) => measureFill(c, contact);
    const fitted = await fitToOnePage(content, meta, async (c) => (await measure(c)).pages);
    const result = await fillPage({ content: fitted.content, meta, profile, index, now: NOW, measure });
    const final = await measure(result.content);
    expect(final.pages).toBe(1);
    expect(final.fill).toBeGreaterThanOrEqual(0.9);
  }, 120_000);
});
