import { describe, expect, it } from "vitest";
import { postSignInDestination } from "@/lib/auth/routing";

// Routing follows profile setup completion (001 FR-019/FR-020 as changed by
// 002 FR-012b): setup until it is complete, the dashboard after.
describe("postSignInDestination", () => {
  it("sends a user whose profile setup is not complete to profile setup (002 FR-012b, 001 FR-019)", () => {
    expect(postSignInDestination(false)).toBe("/setup");
  });

  it("sends a user whose profile setup is complete to the dashboard (001 FR-020)", () => {
    expect(postSignInDestination(true)).toBe("/dashboard");
  });
});
