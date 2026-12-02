import { z } from "zod";

// What the job review must return (contracts/job-review.md). Sent to the
// provider as a strict JSON schema and parsed with it (Principle III).
//
// The shape is strict, but the limits are enforced in code (lib/jobs/review.ts
// applyReview), not here: provider strict mode drops min/max keywords, so the
// model can send fit 0 or a long reason, and one such value would otherwise
// throw away the whole round (found by `npm run eval:jobs`, T049). The code
// clamps fit to 1–8, keeps at most 8 matches and 4 gaps, and trims gaps to 120
// and the reason to 300 characters.

export const REVIEW_LIMITS = { fitMin: 1, fitMax: 8, matchesMax: 8 } as const;

export const reviewSchema = z.strictObject({
  reviews: z.array(
    z.strictObject({
      ref: z.string(),
      keep: z.boolean(),
      fit: z.number(),
      matches: z.array(z.string()),
      gaps: z.array(z.string()),
      reason: z.string(),
    }),
  ),
});

export type ReviewAnswer = z.infer<typeof reviewSchema>;
