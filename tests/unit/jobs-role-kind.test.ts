import { describe, expect, it } from "vitest";
import { roleKindFrom } from "@/lib/jobs/role-kind";

// research.md §R4: role kind from a source's field, else from title words; unknown stays null.

describe("roleKindFrom", () => {
  it.each([
    ["Software Engineering Intern", "internship"],
    ["Summer Internship - Data", "internship"],
    ["Co-op Student, Firmware", "internship"],
    ["Werkstudent Software Development", "internship"],
    ["Part-time Web Developer", "part_time"],
    ["Part Time Barista", "part_time"],
    ["Contract Web Developer", "contract"],
    ["Freelance Designer", "contract"],
    ["Full-time Backend Engineer", "full_time"],
    ["Backend Engineer", null],
    ["Internal Tools Engineer", null],
    ["International Sales Lead", null],
  ])("reads %j as %s", (title, kind) => {
    expect(roleKindFrom([title])).toBe(kind);
  });

  it("prefers the source's own field over the title", () => {
    expect(roleKindFrom(["Internship"], "Software Engineer")).toBe("internship");
    expect(roleKindFrom(["Full-time"], "Engineering Intern")).toBe("full_time");
    expect(roleKindFrom(["Teilzeitbeschäftigung"], "Web Developer")).toBe("part_time");
  });

  it("falls back to the title when the field is unknown or empty", () => {
    expect(roleKindFrom(["berufserfahren"], "Data Intern")).toBe("internship");
    expect(roleKindFrom([], "Data Intern")).toBe("internship");
    expect(roleKindFrom([undefined, null], undefined)).toBeNull();
  });
});
