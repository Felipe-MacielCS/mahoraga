import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getAiClient } from "@/lib/ai";
import { buildAiInput, buildRetryInput } from "@/lib/resume/ai-input";
import { TAILOR_TIMING } from "@/lib/resume/constants";
import { outputSchema, replacementsSchema } from "@/lib/resume/output-schema";
import { PROMPT_VERSION, SYSTEM_PROMPT } from "@/lib/resume/prompt";
import { countReasons, verifyEntries, verifySummary } from "@/lib/resume/verify";
import { profileFromFixture, readJob } from "../tests/helpers/resume-profile";

// Prompt evaluation against the real provider (research.md §R5, T070). Run by
// hand with `npm run eval:tailor` when the prompt changes; never in CI. Uses
// only the fake fixtures and prints counts and timings, never resume text.

const JOBS = readdirSync(path.join("tests", "fixtures", "tailoring", "jobs")).map((file) => file.replace(/\.txt$/, ""));
const PROFILES = ["student", "experienced"] as const;
const SPANISH = /\b(de|la|con|para|los|las|del|una)\b/gi;

type Row = { case: string; kept: number; rejected: string; retried: boolean; seconds: number; english?: string };

describe("tailoring prompt evaluation", () => {
  it(
    "runs every profile against every job",
    async () => {
      expect(process.env.AI_PROVIDER, "Set AI_PROVIDER=groq (and AI_MODEL, AI_API_KEY) in .env.local").toBe("groq");
      const { client, model } = await getAiClient();
      const rows: Row[] = [];

      for (const profileName of PROFILES) {
        for (const job of JOBS) {
          const started = performance.now();
          const { user, index } = buildAiInput(profileFromFixture(profileName), readJob(job));
          const answer = await client.generateJson({ name: "tailored_resume", system: SYSTEM_PROMPT, user, schema: outputSchema, timeoutMs: TAILOR_TIMING.callTimeoutMs });
          if (!answer.ok) {
            rows.push({ case: `${profileName} × ${job}`, kept: 0, rejected: `AI ${answer.code}`, retried: false, seconds: (performance.now() - started) / 1000 });
            continue;
          }
          const first = verifyEntries(answer.data.entries, index);
          const summary = verifySummary(answer.data.summary, index);
          let rejections = [...first.rejected, ...summary.rejected];
          let kept = first.entries.reduce((n, e) => n + e.bullets.length, 0) + summary.kept.length;
          let retried = false;
          const keptTexts = first.entries.flatMap((e) => e.bullets.map((b) => b.text));

          if (rejections.length > 0) {
            retried = true;
            const retry = await client.generateJson({
              name: "replacements",
              system: SYSTEM_PROMPT,
              user: buildRetryInput(user, rejections.map((r) => ({ entry: r.entryRef ?? "summary", text: r.bullet.text, sources: r.bullet.sources, reasons: r.reasons }))),
              schema: replacementsSchema,
              timeoutMs: TAILOR_TIMING.callTimeoutMs,
            });
            if (retry.ok) {
              for (const entry of first.entries) {
                const bullets = retry.data.replacements.filter((r) => r.entry === entry.ref).map(({ text, sources }) => ({ text, sources }));
                if (bullets.length === 0) continue;
                const checked = verifyEntries([{ ref: entry.ref, rank: entry.rank, bullets }], index, first.verbCounts);
                kept += checked.entries[0]?.bullets.length ?? 0;
                keptTexts.push(...(checked.entries[0]?.bullets.map((b) => b.text) ?? []));
                rejections = [...rejections, ...checked.rejected];
              }
            }
          }

          const row: Row = {
            case: `${profileName} × ${job}`,
            kept,
            rejected: Object.entries(countReasons(rejections)).map(([code, n]) => `${code}:${n}`).join(" ") || "none",
            retried,
            seconds: Math.round((performance.now() - started) / 100) / 10,
          };
          if (job === "spanish") {
            const spanishWords = keptTexts.join(" ").match(SPANISH)?.length ?? 0;
            row.english = spanishWords === 0 ? "yes" : `no (${spanishWords} Spanish words)`;
          }
          rows.push(row);
        }
      }

      const fast = rows.filter((row) => row.seconds <= 30).length;
      console.log(`\nPrompt ${PROMPT_VERSION}, model ${model}`);
      console.table(rows);
      console.log(`${fast} of ${rows.length} cases finished within 30 s (${Math.round((fast / rows.length) * 100)}%; SC-003 wants 90%).`);
      const weak = rows.filter((row) => row.kept === 0);
      if (weak.length > 0) console.log(`Cases with no bullets kept: ${weak.map((row) => row.case).join(", ")}`);
    },
    20 * 60_000,
  );
});
