import { describe, expect, it } from "vitest";
import { emailSchema, normalizeEmail, passwordSchema, signUpSchema } from "@/lib/auth/schemas";

describe("normalizeEmail (FR-004)", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Student@Example.com ")).toBe("student@example.com");
  });
});

describe("emailSchema", () => {
  it.each(["a@", "@b.com", "plain", ""])("rejects %j", (value) => {
    const result = emailSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("INVALID_EMAIL");
  });

  it("normalizes a valid address", () => {
    expect(emailSchema.parse(" Student@Example.COM ")).toBe("student@example.com");
  });
});

describe("passwordSchema (FR-003)", () => {
  it("rejects 7 characters as too short", () => {
    expect(passwordSchema.safeParse("a".repeat(7)).error?.issues[0].message).toBe("PASSWORD_TOO_SHORT");
  });

  it("rejects 73 characters as too long", () => {
    expect(passwordSchema.safeParse("a".repeat(73)).error?.issues[0].message).toBe("PASSWORD_TOO_LONG");
  });

  it.each([8, 72])("accepts %i characters", (length) => {
    expect(passwordSchema.safeParse("a".repeat(length)).success).toBe(true);
  });
});

describe("signUpSchema", () => {
  it("reports each bad field by name", () => {
    const result = signUpSchema.safeParse({ email: "nope", password: "short" });
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(["email", "password"]);
  });
});
