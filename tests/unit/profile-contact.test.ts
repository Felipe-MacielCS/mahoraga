import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone } from "@/lib/profile/phone";
import { contactSchema, resumeName } from "@/lib/profile/schemas";
import { isGitHubHost, isLinkedInHost, normalizeUrl } from "@/lib/profile/urls";

// User Story 1 (FR-001 to FR-008), research.md §R7.

const valid = { fullName: "Avery Example", contactEmail: "avery@example.test" };

function firstIssue(input: Record<string, unknown>) {
  const result = contactSchema.safeParse(input);
  return result.success ? null : { code: result.error.issues[0].message, field: result.error.issues[0].path.join(".") };
}

describe("contactSchema", () => {
  it("needs only a full name and a contact email (FR-002)", () => {
    expect(contactSchema.parse(valid)).toEqual({
      fullName: "Avery Example",
      preferredName: null,
      contactEmail: "avery@example.test",
      phone: null,
      linkedinUrl: null,
      githubUrl: null,
      websiteUrl: null,
    });
  });

  it("requires a full name of 1 to 200 characters", () => {
    expect(firstIssue({ ...valid, fullName: "   " })).toEqual({ code: "REQUIRED", field: "fullName" });
    expect(firstIssue({ ...valid, fullName: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "fullName" });
  });

  it("keeps an optional preferred name of up to 200 characters", () => {
    expect(contactSchema.parse({ ...valid, preferredName: "  Ave " }).preferredName).toBe("Ave");
    expect(firstIssue({ ...valid, preferredName: "a".repeat(201) })).toEqual({ code: "TOO_LONG", field: "preferredName" });
  });

  it("requires a well-formed contact email, trimmed and lowercased (FR-004)", () => {
    expect(contactSchema.parse({ ...valid, contactEmail: "  Avery@Example.TEST " }).contactEmail).toBe("avery@example.test");
    expect(firstIssue({ ...valid, contactEmail: "" })).toEqual({ code: "REQUIRED", field: "contactEmail" });
    expect(firstIssue({ ...valid, contactEmail: "not-an-email" })).toEqual({ code: "INVALID_EMAIL", field: "contactEmail" });
  });

  it("normalizes phone numbers and refuses non-numbers (FR-005)", () => {
    expect(contactSchema.parse({ ...valid, phone: "(555) 123-4567" }).phone).toBe("+15551234567");
    expect(firstIssue({ ...valid, phone: "12345" })).toEqual({ code: "INVALID_PHONE", field: "phone" });
  });

  it("accepts LinkedIn and GitHub links only for their own sites (FR-006, US1-4)", () => {
    expect(contactSchema.parse({ ...valid, linkedinUrl: "linkedin.com/in/example" }).linkedinUrl).toBe(
      "https://linkedin.com/in/example",
    );
    expect(contactSchema.parse({ ...valid, linkedinUrl: "www.linkedin.com/in/x" }).linkedinUrl).toBe("https://www.linkedin.com/in/x");
    expect(firstIssue({ ...valid, linkedinUrl: "github.com/x" })).toEqual({ code: "NOT_LINKEDIN", field: "linkedinUrl" });
    expect(contactSchema.parse({ ...valid, githubUrl: "github.com/example" }).githubUrl).toBe("https://github.com/example");
    expect(firstIssue({ ...valid, githubUrl: "gitlab.com/x" })).toEqual({ code: "NOT_GITHUB", field: "githubUrl" });
  });

  it("accepts any web address for the website and stores it as https (FR-006)", () => {
    expect(contactSchema.parse({ ...valid, websiteUrl: "example.dev" }).websiteUrl).toBe("https://example.dev");
    expect(firstIssue({ ...valid, websiteUrl: "ftp://x.example" })).toEqual({ code: "INVALID_URL", field: "websiteUrl" });
    expect(firstIssue({ ...valid, websiteUrl: "not a url" })).toEqual({ code: "INVALID_URL", field: "websiteUrl" });
    expect(firstIssue({ ...valid, websiteUrl: `example.dev/${"a".repeat(2048)}` })).toEqual({ code: "TOO_LONG", field: "websiteUrl" });
  });

  it("turns empty optional fields into null", () => {
    const parsed = contactSchema.parse({ ...valid, preferredName: "", phone: " ", linkedinUrl: "", githubUrl: "", websiteUrl: "" });
    expect([parsed.preferredName, parsed.phone, parsed.linkedinUrl, parsed.githubUrl, parsed.websiteUrl]).toEqual([
      null, null, null, null, null,
    ]);
  });
});

describe("normalizePhone", () => {
  it.each([
    ["(555) 123-4567", "+15551234567"],
    ["555.123.4567", "+15551234567"],
    ["1-555-123-4567", "+15551234567"],
    ["+1 555 123 4567", "+15551234567"],
    ["+44 20 7946 0958", "+442079460958"],
    ["+81 3-1234-5678", "+81312345678"],
  ])("normalizes %s to %s", (raw, e164) => {
    expect(normalizePhone(raw)).toBe(e164);
  });

  it.each(["12345", "+0123456789", "555-123-456", "+1234567", "+1234567890123456", "call me", "555-123-4567 ext 2"])(
    "refuses %s",
    (raw) => {
      expect(normalizePhone(raw)).toBeNull();
    },
  );

  it("formats a US number for display", () => {
    expect(formatPhone("+15551234567")).toBe("(555) 123-4567");
    expect(formatPhone("+442079460958")).toBe("+442079460958");
  });
});

describe("links", () => {
  it("adds https:// when there is no scheme", () => {
    expect(normalizeUrl("example.dev/me")).toBe("https://example.dev/me");
    expect(normalizeUrl("http://example.dev")).toBe("http://example.dev");
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("localhost")).toBeNull();
  });

  it("recognizes LinkedIn and GitHub hosts", () => {
    expect(isLinkedInHost("linkedin.com")).toBe(true);
    expect(isLinkedInHost("www.linkedin.com")).toBe(true);
    expect(isLinkedInHost("evil-linkedin.com")).toBe(false);
    expect(isLinkedInHost("linkedin.com.evil.test")).toBe(false);
    expect(isGitHubHost("github.com")).toBe(true);
    expect(isGitHubHost("www.github.com")).toBe(true);
    expect(isGitHubHost("gist.github.com")).toBe(false);
  });
});

describe("resumeName (FR-007)", () => {
  it("uses the preferred name when there is one, otherwise the full name", () => {
    expect(resumeName({ fullName: "Avery Example", preferredName: "Ave" })).toBe("Ave");
    expect(resumeName({ fullName: "Avery Example", preferredName: null })).toBe("Avery Example");
  });
});
