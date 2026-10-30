import { describe, expect, it } from "vitest";
import { parseCallbackParams } from "@/lib/auth/callback-params";

const params = (query: string) => new URLSearchParams(query);

describe("parseCallbackParams", () => {
  it("accepts an authorization code", () => {
    expect(parseCallbackParams(params("code=abc123"))).toEqual({ kind: "code", code: "abc123" });
  });

  it("treats a denial or cancel from Google as cancelled (FR-007)", () => {
    expect(parseCallbackParams(params("error=access_denied&error_description=User+denied"))).toEqual({
      kind: "notice",
      notice: "google_cancelled",
    });
  });

  it("treats any other provider error as unavailable", () => {
    expect(parseCallbackParams(params("error=server_error"))).toEqual({ kind: "notice", notice: "google_unavailable" });
  });

  it("treats an empty or malformed query as unavailable", () => {
    expect(parseCallbackParams(params(""))).toEqual({ kind: "notice", notice: "google_unavailable" });
    expect(parseCallbackParams(params("code="))).toEqual({ kind: "notice", notice: "google_unavailable" });
  });
});
