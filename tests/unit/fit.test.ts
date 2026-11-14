import { describe, expect, it } from "vitest";
import { buildAiInput } from "@/lib/resume/ai-input";
import { assembleResume } from "@/lib/resume/assemble";
import { fitToOnePage } from "@/lib/resume/fit";
import { outputSchema } from "@/lib/resume/output-schema";
import { countPages } from "@/lib/resume/pdf/render";
import { RESUME_LAYOUT } from "@/lib/resume/pdf/layout";
import type { ResumeContent } from "@/lib/resume/stored-schema";
import { verifyEntries, verifySummary } from "@/lib/resume/verify";
import { profileFromFixture, readAnswer } from "../helpers/resume-profile";

// FR-016, FR-018, SC-004, research.md §R6: trim the least relevant content
// until the resume fits one page, never shrinking text or margins.

const NOW = new Date("2026-11-08T12:00:00Z");
const profile = profileFromFixture("student");

function tooLong() {
  const output = outputSchema.parse(readAnswer("too-long"));
  const { index } = buildAiInput(profile, "x".repeat(200), NOW);
  return assembleResume({
    output,
    entries: verifyEntries(output.entries, index).entries,
    summary: verifySummary(output.summary, index).kept,
    index,
    profile,
    now: NOW,
  });
}

const bulletCount = (content: ResumeContent) =>
  [...content.experience, ...content.projects].reduce((total, entry) => total + entry.bullets.length, 0);

describe("fitToOnePage trimming order", () => {
  it("removes coursework, then the summary, then bullets of the lowest-ranked entries, then entries", async () => {
    const { content, meta } = tooLong();
    const startBullets = bulletCount(content);
    // A fake measure: one page once only 3 bullets are left.
    const measure = async (c: ResumeContent) => (bulletCount(c) <= 3 && c.experience.length + c.projects.length <= 2 ? 1 : 2);
    const result = await fitToOnePage(content, meta, measure);

    expect(result.removed[0]).toEqual({ kind: "courses" });
    expect(result.removed[1]).toEqual({ kind: "summary" });
    const firstBullet = result.removed[2];
    expect(firstBullet.kind).toBe("bullet");
    // The first bullet removed belongs to the lowest-ranked entry (rank 4: Budget Tracker).
    expect(firstBullet.kind === "bullet" && firstBullet.entryId).toBe(profile.projects[1].id);
    const kinds = result.removed.map((step) => step.kind);
    expect(kinds.lastIndexOf("bullet")).toBeLessThan(kinds.indexOf("entry"));
    expect(startBullets).toBeGreaterThan(3);
    expect(result.content.education[0].courses).toEqual([]);
    expect(result.content.summary ?? []).toEqual([]);
  });

  it("removes evidence for required items last", async () => {
    const { content, meta } = tooLong();
    const result = await fitToOnePage(content, meta, async () => 2);
    const protectedSteps = result.removed
      .map((step, i) => ({ step, i }))
      .filter(({ step }) => step.kind === "bullet" && step.sources.some((id) => meta.protectedSources.includes(id)));
    const firstProtected = protectedSteps[0]?.i ?? Infinity;
    const lastUnprotectedBullet = result.removed.findLastIndex(
      (step) => step.kind === "bullet" && !step.sources.some((id) => meta.protectedSources.includes(id)),
    );
    expect(protectedSteps.length).toBeGreaterThan(0);
    expect(lastUnprotectedBullet).toBeLessThan(firstProtected);
  });

  it("leaves a resume that already fits unchanged", async () => {
    const { content, meta } = tooLong();
    const result = await fitToOnePage(content, meta, async () => 1);
    expect(result.removed).toEqual([]);
    expect(result.content).toEqual(content);
  });
});

describe("one page in the real PDF", () => {
  it("fits the too-long answer onto exactly one page", async () => {
    const { content, meta } = tooLong();
    const contact = profile.contact!;
    expect(await countPages(content, contact)).toBeGreaterThan(1);
    const result = await fitToOnePage(content, meta, (c) => countPages(c, contact));
    expect(await countPages(result.content, contact)).toBe(1);
  }, 60_000);

  it("keeps body text between 10 and 11 pt and margins at least half an inch (FR-018)", () => {
    expect(RESUME_LAYOUT.margin).toBeGreaterThanOrEqual(36);
    expect(RESUME_LAYOUT.scales[0].bodySize).toBe(10);
    for (const scale of RESUME_LAYOUT.scales) {
      expect(scale.bodySize).toBeGreaterThanOrEqual(10);
      expect(scale.bodySize).toBeLessThanOrEqual(11);
    }
  });
});
