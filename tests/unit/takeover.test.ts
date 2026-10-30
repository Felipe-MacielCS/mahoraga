import { describe, expect, it } from "vitest";
import { decideGoogleCallback, randomSecret } from "@/lib/auth/takeover";

describe("decideGoogleCallback (FR-011)", () => {
  it("takes over a password account whose email was never verified", () => {
    expect(decideGoogleCallback({ passwordSet: true, emailVerified: false })).toBe("takeover");
  });

  it("links Google to a password account whose email was verified by a reset", () => {
    expect(decideGoogleCallback({ passwordSet: true, emailVerified: true })).toBe("link");
  });

  it.each([
    { passwordSet: false, emailVerified: false },
    { passwordSet: false, emailVerified: true },
  ])("does nothing for a Google-only account %o", (flags) => {
    expect(decideGoogleCallback(flags)).toBe("none");
  });
});

describe("randomSecret", () => {
  it("is long, URL-safe and different every time", () => {
    const a = randomSecret();
    expect(a).toMatch(/^[A-Za-z0-9_-]{64,}$/);
    expect(randomSecret()).not.toBe(a);
  });
});
