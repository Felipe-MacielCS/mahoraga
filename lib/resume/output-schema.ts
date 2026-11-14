import { z } from "zod";

// What the model may return (contracts/ai-interface.md §Output). It chooses
// items by short reference and writes bullets, the summary and suggestions;
// it has no field for headings, dates, skill names or course titles, so it
// can't change them (FR-010).

const ref = z.string().max(8);
const sourcedText = (max: number) => z.strictObject({ text: z.string().max(max), sources: z.array(ref).max(6) });

export const outputSchema = z.strictObject({
  analysis: z.strictObject({
    company: z.string().max(200).nullable(),
    jobTitle: z.string().max(200).nullable(),
    asksForGpa: z.boolean(),
    requirements: z
      .array(
        z.strictObject({
          text: z.string().max(300),
          kind: z.enum(["hard", "required", "preferred"]),
          category: z.enum([
            "skill",
            "experience",
            "education",
            "certification",
            "license",
            "work_authorization",
            "clearance",
            "location",
            "other",
          ]),
          evidence: z.enum(["strong", "partial", "none"]),
          refs: z.array(ref).max(20),
        }),
      )
      .max(40),
  }),
  summary: z.array(sourcedText(300)).max(3),
  entries: z
    .array(
      z.strictObject({
        ref,
        rank: z.number().int().min(1),
        bullets: z.array(sourcedText(400)).max(6),
      }),
    )
    .max(30),
  skills: z.array(ref).max(40),
  courses: z.array(ref).max(8),
  suggestions: z.array(z.string().max(300)).max(6),
});

export type ModelOutput = z.infer<typeof outputSchema>;
export type ModelRequirement = ModelOutput["analysis"]["requirements"][number];

export const replacementsSchema = z.strictObject({
  replacements: z.array(z.strictObject({ entry: ref, text: z.string().max(400), sources: z.array(ref).max(6) })).max(30),
});

export type Replacements = z.infer<typeof replacementsSchema>;
