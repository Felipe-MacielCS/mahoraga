import "server-only";
import { withRls } from "@/db/client";
import { finishGeneration, startGeneration, type FinishDetails } from "@/db/queries/generation-events";
import { loadProfileForResume } from "@/db/queries/resume-profile";
import { type SourceJob, upsertUnsaved } from "@/db/queries/resumes";
import { type AiFailureCode, configuredModel, getAiClient } from "@/lib/ai";
import { buildAiInput, buildRetryInput, type RefIndex } from "./ai-input";
import { assembleResume } from "./assemble";
import { TAILOR_TIMING } from "./constants";
import { fingerprintsFor } from "./fingerprint";
import { fillPage, measureFill } from "./fill";
import { fitToOnePage } from "./fit";
import { outputSchema, replacementsSchema, type ModelOutput } from "./output-schema";
import { hasAccomplishments } from "./profile";
import { PROMPT_VERSION, SYSTEM_PROMPT } from "./prompt";
import { buildReport } from "./report";
import { fail, type ResumeResult } from "./result";
import {
  cleanOutput,
  countReasons,
  type DraftBullet,
  type DraftEntry,
  type Rejection,
  stripRefMarkers,
  verifyEntries,
  verifySummary,
} from "./verify";

// The whole generation (contracts/resume-actions.md "Generation pipeline"):
// profile check, daily limit, one AI call, the truthfulness check, one retry
// for rejected bullets, assembly, the one-page fit, fingerprints, storage.
// Every path after the limit check records how the generation ended (FR-037),
// and no failure stores a resume (FR-032).

const OUTCOME_FOR: Record<AiFailureCode, FinishDetails["outcome"]> = {
  QUOTA: "quota",
  TIMEOUT: "timeout",
  UNAVAILABLE: "unavailable",
  INVALID_OUTPUT: "invalid_output",
};

type Verified = { entries: DraftEntry[]; summary: DraftBullet[]; rejected: Rejection[]; retried: boolean };

/** Asks once for replacements of rejected bullets and summary sentences (FR-009), then checks them again. */
async function retryRejected(
  first: { entries: DraftEntry[]; summary: DraftBullet[]; rejected: Rejection[]; verbCounts: Map<string, number> },
  context: { user: string; index: RefIndex; timeoutMs: number },
): Promise<{ entries: DraftEntry[]; summary: DraftBullet[]; rejected: Rejection[] }> {
  const { client } = await getAiClient();
  const result = await client.generateJson({
    name: "replacements",
    system: SYSTEM_PROMPT,
    user: buildRetryInput(
      context.user,
      first.rejected.map((r) => ({ entry: r.entryRef ?? "summary", text: r.bullet.text, sources: r.bullet.sources, reasons: r.reasons })),
    ),
    schema: replacementsSchema,
    timeoutMs: context.timeoutMs,
  });
  if (!result.ok) return { entries: first.entries, summary: first.summary, rejected: [] };

  const entries = first.entries.map((entry) => ({ ...entry, bullets: [...entry.bullets] }));
  const rejected: Rejection[] = [];
  let verbCounts = first.verbCounts;
  for (const entry of entries) {
    const bullets = result.data.replacements
      .filter((r) => r.entry === entry.ref)
      .map(({ text, sources }) => ({ text: stripRefMarkers(text), sources }));
    if (bullets.length === 0) continue;
    const checked = verifyEntries([{ ref: entry.ref, rank: entry.rank, bullets }], context.index, verbCounts);
    verbCounts = checked.verbCounts;
    entry.bullets.push(...(checked.entries[0]?.bullets ?? []));
    rejected.push(...checked.rejected);
  }
  const summaryRetry = verifySummary(
    result.data.replacements.filter((r) => r.entry === "summary").map(({ text, sources }) => ({ text: stripRefMarkers(text), sources })),
    context.index,
  );
  rejected.push(...summaryRetry.rejected);
  // A replacement for an entry the model didn't list is dropped, not shown.
  return { entries, summary: [...first.summary, ...summaryRetry.kept].slice(0, 3), rejected };
}

function verifyWithRetry(output: ModelOutput, user: string, index: RefIndex, timeLeft: () => number): Promise<Verified> {
  const checked = verifyEntries(output.entries, index);
  const summary = verifySummary(output.summary, index);
  const first = { entries: checked.entries, summary: summary.kept, rejected: [...checked.rejected, ...summary.rejected], verbCounts: checked.verbCounts };
  if (first.rejected.length === 0 || timeLeft() < TAILOR_TIMING.retryNeedsMs) {
    return Promise.resolve({ ...first, retried: false });
  }
  const timeoutMs = Math.min(TAILOR_TIMING.callTimeoutMs, timeLeft());
  return retryRejected(first, { user, index, timeoutMs }).then((second) => ({
    entries: second.entries,
    summary: second.summary,
    rejected: [...first.rejected, ...second.rejected],
    retried: true,
  }));
}

export async function generateResumeFor(
  user: { id: string },
  accessToken: string,
  jobDescription: string,
  options: { regeneratesId?: string; sourceJob?: SourceJob | null } = {},
): Promise<ResumeResult<{ id: string }>> {
  const profile = await withRls(accessToken, loadProfileForResume);
  if (!profile.setupComplete || !profile.contact || !hasAccomplishments(profile)) return fail("PROFILE_INCOMPLETE");
  const contact = profile.contact;

  const meta = { promptVersion: PROMPT_VERSION, model: configuredModel() };
  const started = await startGeneration(user.id, meta);
  if (!started.ok) return fail("DAILY_LIMIT", { resetsAt: started.resetsAt });

  const t0 = performance.now();
  const timeLeft = () => TAILOR_TIMING.budgetMs - (performance.now() - t0);
  const finish = (details: Omit<FinishDetails, "durationMs">) =>
    finishGeneration(started.eventId, user.id, { ...details, durationMs: performance.now() - t0 });

  try {
    const now = new Date();
    const { user: message, index } = buildAiInput(profile, jobDescription, now);
    const { client } = await getAiClient();
    const answer = await client.generateJson({
      name: "tailored_resume",
      system: SYSTEM_PROMPT,
      user: message,
      schema: outputSchema,
      timeoutMs: TAILOR_TIMING.callTimeoutMs,
    });
    if (!answer.ok) {
      await finish({ outcome: OUTCOME_FOR[answer.code], rejectedCount: 0, reasonCounts: {}, retried: false });
      return fail(answer.code === "INVALID_OUTPUT" ? "AI_INCOMPLETE" : "AI_UNAVAILABLE");
    }
    const output = cleanOutput(answer.data);

    const verified = await verifyWithRetry(output, message, index, timeLeft);
    const counts = { rejectedCount: verified.rejected.length, reasonCounts: countReasons(verified.rejected), retried: verified.retried };
    if (!verified.entries.some((entry) => entry.bullets.length > 0)) {
      await finish({ outcome: "rejected", ...counts });
      return fail("GENERATION_REJECTED");
    }

    const assembled = assembleResume({ output, entries: verified.entries, summary: verified.summary, index, profile, now });
    // Trim to one page, then fill the page with more of the user's own content (FR-016, FR-016a).
    const measure = (content: typeof assembled.content) => measureFill(content, contact);
    const fitted = await fitToOnePage(assembled.content, assembled.meta, async (content) => (await measure(content)).pages);
    const filled = await fillPage({ content: fitted.content, meta: assembled.meta, profile, index, now, measure });
    const report = { ...buildReport(output),...(filled.pageNotFull ? { pageNotFull: true } : {}) };
    const id = await upsertUnsaved(user.id, {
      jobDescription,
      // Feature 004: a resume made from a found job takes the job's own company and title.
      suggestedCompany: (options.sourceJob?.company ?? answer.data.analysis.company)?.trim().slice(0, 200) || null,
      suggestedJobTitle: (options.sourceJob?.title ?? answer.data.analysis.jobTitle)?.trim().slice(0, 200) || null,
      content: filled.content,
      report,
      fingerprints: fingerprintsFor(filled.content, profile),
      regeneratesId: options.regeneratesId ?? null,
      sourceJob: options.sourceJob ?? null,
      promptVersion: PROMPT_VERSION,
      model: answer.model,
    });
    await finish({ outcome: "success", ...counts });
    return { ok: true, data: { id } };
  } catch (error) {
    console.error("resume generation failed", error instanceof Error ? error.name : typeof error);
    await finish({ outcome: "unavailable", rejectedCount: 0, reasonCounts: {}, retried: false });
    return fail("UNKNOWN");
  }
}
