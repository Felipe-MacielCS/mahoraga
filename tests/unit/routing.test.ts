import { describe, expect, it } from "vitest";
import { postSignInDestination } from "@/lib/auth/routing";

describe("postSignInDestination", () => {
  it("sends a first-ever sign-in to profile setup (FR-019)", () => {
    expect(postSignInDestination(true)).toBe("/setup");
  });

  it("sends every later sign-in to the dashboard (FR-020)", () => {
    expect(postSignInDestination(false)).toBe("/dashboard");
  });
});
