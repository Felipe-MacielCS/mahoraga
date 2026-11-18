import { z } from "zod";
import type { NormalizedPosting, SourceResult } from "../types";

// Helpers shared by the source adapters. Every response is parsed with Zod
// (Principle III): a response that isn't the expected shape at all is
// BAD_RESPONSE; a single posting that fails is dropped and counted.

export function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

export const optionalText = z.string().nullish();
export const numberOrString = z.union([z.number(), z.string()]).nullish();

/** Maps each raw item with `toPosting`; items that fail their schema or the field rules are counted as dropped. */
export function mapItems<S extends z.ZodType>(
  items: readonly unknown[],
  schema: S,
  toPosting: (item: z.infer<S>) => NormalizedPosting | null,
): { postings: NormalizedPosting[]; dropped: number } {
  const postings: NormalizedPosting[] = [];
  let dropped = 0;
  for (const raw of items) {
    const parsed = schema.safeParse(raw);
    const posting = parsed.success ? toPosting(parsed.data) : null;
    if (posting) postings.push(posting);
    else dropped += 1;
  }
  return { postings, dropped };
}

export const badResponse: SourceResult = { ok: false, code: "BAD_RESPONSE" };
