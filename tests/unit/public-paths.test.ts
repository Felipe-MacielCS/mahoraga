import { describe, expect, it } from "vitest";
import { isPublicPath } from "@/lib/auth/routing";

describe("isPublicPath (contracts/routes.md)", () => {
  it.each(["/", "/reset-password", "/reset-password/new", "/auth/callback", "/auth/confirm"])(
    "%s is open to signed-out visitors",
    (path) => {
      expect(isPublicPath(path)).toBe(true);
    },
  );

  it.each(["/dashboard", "/setup", "/settings", "/reset-passwordx", "/reset-password/new/extra", "/auth", "/authx"])(
    "%s requires a session",
    (path) => {
      expect(isPublicPath(path)).toBe(false);
    },
  );
});
