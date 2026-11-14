import { describe, expect, it } from "vitest";
import { z } from "zod";
import { profileMessage } from "@/lib/profile/messages";
import { fail, fromZodError, ok } from "@/lib/profile/result";
import { requiredText } from "@/lib/profile/text";

// contracts/profile-actions.md: results carry an error code, the field, and
// for TOO_LONG the limit, so the message can say how long a field can be
// (spec Edge Case "Very long text"; analysis finding I3).

describe("ProfileResult helpers", () => {
  it("builds success and failure results", () => {
    expect(ok()).toEqual({ ok: true });
    expect(ok({ id: "x" })).toEqual({ ok: true, data: { id: "x" } });
    expect(fail("NOT_FOUND")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(fail("REQUIRED", "title")).toEqual({ ok: false, code: "REQUIRED", field: "title" });
  });

  it("maps a too-long field to TOO_LONG with its field and limit", () => {
    const schema = z.object({ title: requiredText(200) });
    const parsed = schema.safeParse({ title: "a".repeat(201) });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(fromZodError(parsed.error)).toEqual({ ok: false, code: "TOO_LONG", field: "title", max: 200 });
  });

  it("joins nested paths into the field name", () => {
    const schema = z.object({ accomplishments: z.array(z.object({ text: requiredText(500) })) });
    const parsed = schema.safeParse({ accomplishments: [{ text: "ok" }, { text: " " }] });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(fromZodError(parsed.error)).toEqual({ ok: false, code: "REQUIRED", field: "accomplishments.1.text" });
    }
  });

  it("falls back to UNKNOWN for a message that is not a profile code", () => {
    const parsed = z.object({ n: z.number() }).safeParse({ n: "x" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(fromZodError(parsed.error).code).toBe("UNKNOWN");
  });
});

describe("profileMessage", () => {
  it("says how long a field can be", () => {
    expect(profileMessage("TOO_LONG", { label: "Title", max: 200 })).toBe("Title can be at most 200 characters.");
  });

  it("names the field for a missing value", () => {
    expect(profileMessage("REQUIRED", { label: "Full name" })).toBe("Full name is required.");
  });

  it("has a message for every code", () => {
    for (const code of [
      "REQUIRED", "TOO_LONG", "INVALID_EMAIL", "INVALID_PHONE", "INVALID_URL", "NOT_LINKEDIN", "NOT_GITHUB",
      "INVALID_MONTH", "END_BEFORE_START", "INVALID_GPA", "GPA_SCALE_REQUIRED", "INVALID_GRADE",
      "INVALID_CREDITS", "ACCOMPLISHMENT_REQUIRED", "DUPLICATE_SKILL", "SCHOOL_REQUIRED", "LIMIT_REACHED",
      "NOT_FOUND", "UNKNOWN",
    ] as const) {
      expect(profileMessage(code, { label: "Field", max: 10 }).length).toBeGreaterThan(5);
    }
  });
});
