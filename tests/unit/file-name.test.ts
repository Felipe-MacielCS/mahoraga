import { describe, expect, it } from "vitest";
import { resumeFileName } from "@/lib/resume/file-name";

// FR-024 and the spec's edge cases on names: First_Last_Resume_Company.pdf.

describe("resumeFileName", () => {
  it("joins the name, Resume and the company", () => {
    expect(resumeFileName("Jane Doe", "Acme")).toBe("Jane_Doe_Resume_Acme.pdf");
  });

  it("maps accented letters to plain ones", () => {
    expect(resumeFileName("José Núñez", "Société Générale")).toBe("Jose_Nunez_Resume_Societe_Generale.pdf");
  });

  it("drops characters that aren't allowed in file names", () => {
    expect(resumeFileName("Jane Doe", "AT&T / Mobility")).toBe("Jane_Doe_Resume_ATT_Mobility.pdf");
    expect(resumeFileName("Jane \"JD\" Doe", 'Acme: "Robots" <Inc>')).toBe("Jane_JD_Doe_Resume_Acme_Robots_Inc.pdf");
  });

  it("leaves the company out when none is known", () => {
    expect(resumeFileName("Jane Doe", null)).toBe("Jane_Doe_Resume.pdf");
    expect(resumeFileName("Jane Doe", "  &&  ")).toBe("Jane_Doe_Resume.pdf");
  });

  it("uses only letters, digits, hyphens and underscores", () => {
    expect(resumeFileName("Łukasz Ó'Brien-Smith", "Ünïcødé 株式会社")).toMatch(/^[A-Za-z0-9_-]+\.pdf$/);
  });

  it("falls back to Resume.pdf when nothing usable is left", () => {
    expect(resumeFileName("株式会社", null)).toBe("Resume.pdf");
  });
});
