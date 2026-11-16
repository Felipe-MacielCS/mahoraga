import { describe, expect, it } from "vitest";
import { buildTerms, codeScore, findCandidates, isEntryTitle, isSeniorTitle, type MatchPreferences, professionalMonths } from "@/lib/jobs/candidates";
import type { CachedPosting } from "@/lib/jobs/types";
import { dedupeKey } from "@/lib/jobs/dedupe";
import { profileFromFixture } from "../helpers/resume-profile";
import { NOW } from "../helpers/jobs";

// FR-003, FR-009, FR-017, FR-027, FR-028, research.md §R5: candidates found in
// code from the profile's terms and the user's preferences.

const student = profileFromFixture("student");
const anyPrefs: MatchPreferences = { location: null, includeRemote: true, remoteOnly: false, roleKinds: [] };

let n = 0;
function posting(overrides: Partial<CachedPosting> = {}): CachedPosting {
  n += 1;
  const base = {
    id: `id-${n}`,
    source: "remoteok" as const,
    board: null,
    externalId: `ext-${n}`,
    title: "Software Engineer",
    company: `Example Co ${n}`,
    location: "Example City",
    remote: false,
    roleKind: null,
    postedAt: new Date(NOW.getTime() - 86_400_000),
    url: `https://remoteok.com/remote-jobs/${n}`,
    description: "Build things with TypeScript.",
    ...overrides,
  };
  return { ...base, dedupeKey: overrides.dedupeKey ?? dedupeKey(base) };
}

describe("buildTerms", () => {
  it("weights skills 3 and title and field words 2, each term once", () => {
    const terms = buildTerms(student);
    expect(terms).toContainEqual({ text: "typescript", weight: 3 });
    expect(terms).toContainEqual({ text: "node.js", weight: 3 });
    expect(terms).toContainEqual({ text: "software", weight: 2 });
    expect(terms).toContainEqual({ text: "computer", weight: 2 });
    expect(terms).toContainEqual({ text: "science", weight: 2 });
    expect(terms.filter((t) => t.text === "typescript")).toHaveLength(1);
  });

  it("leaves out generic title words", () => {
    const texts = buildTerms(student).map((t) => t.text);
    for (const word of ["intern", "assistant", "of", "and"]) expect(texts).not.toContain(word);
  });
});

describe("codeScore", () => {
  const terms = [
    { text: "typescript", weight: 3 as const },
    { text: "sql", weight: 3 as const },
    { text: "software", weight: 2 as const },
  ];

  it("counts a title match double and each term once", () => {
    const inBody = codeScore(posting({ title: "Developer", description: "TypeScript TypeScript TypeScript" }), terms);
    const inTitle = codeScore(posting({ title: "TypeScript Developer", description: "nothing" }), terms);
    expect(inTitle).toBe(inBody * 2);
  });

  it("is 0 with no shared term and at most 100", () => {
    expect(codeScore(posting({ title: "Registered Nurse", description: "Patient care." }), terms)).toBe(0);
    const all = codeScore(posting({ title: "TypeScript SQL Software", description: "TypeScript SQL software" }), terms);
    expect(all).toBeGreaterThan(0);
    expect(all).toBeLessThanOrEqual(100);
  });

  it("matches whole terms only", () => {
    expect(codeScore(posting({ title: "Writer", description: "We use sqlite and NoSQL." }), [{ text: "sql", weight: 3 }])).toBe(0);
    expect(codeScore(posting({ title: "Writer", description: "Uses Node.js daily." }), [{ text: "node.js", weight: 3 }])).toBeGreaterThan(0);
    expect(codeScore(posting({ title: "Writer", description: "C++ and C# shops." }), [{ text: "c++", weight: 3 }])).toBeGreaterThan(0);
  });
});

describe("findCandidates", () => {
  it("drops postings with no shared term (FR-017)", () => {
    const out = findCandidates([posting({ title: "Long Haul Truck Driver", description: "Drive freight routes." }), posting()], student, anyPrefs, NOW);
    expect(out).toHaveLength(1);
  });

  it("orders by score, then newest first", () => {
    const strong = posting({ title: "TypeScript Software Engineer", description: "React, SQL, Node.js, PostgreSQL" });
    const olderWeak = posting({ description: "Some SQL.", title: "Analyst", postedAt: new Date(NOW.getTime() - 5 * 86_400_000) });
    const newerWeak = posting({ description: "Some SQL.", title: "Analyst" });
    const out = findCandidates([olderWeak, newerWeak, strong], student, anyPrefs, NOW);
    expect(out.map((c) => c.id)).toEqual([strong.id, newerWeak.id, olderWeak.id]);
    expect(out[0].codeScore).toBeGreaterThan(out[1].codeScore);
  });

  it("drops postings older than 30 days", () => {
    const old = posting({ postedAt: new Date(NOW.getTime() - 31 * 86_400_000) });
    expect(findCandidates([old], student, anyPrefs, NOW)).toHaveLength(0);
  });

  it("removes duplicates, keeping the company board's copy", () => {
    const key = "example robotics|software engineering intern|remote us";
    const remote = posting({ source: "remoteok", dedupeKey: key });
    const board = posting({ source: "greenhouse", dedupeKey: key });
    expect(findCandidates([remote, board], student, anyPrefs, NOW).map((c) => c.source)).toEqual(["greenhouse"]);
  });

  describe("preferences (FR-027, FR-028)", () => {
    const city = posting({ location: "Example City, EX", remote: false });
    const town = posting({ location: "Example Town", remote: false });
    const remote = posting({ location: "Worldwide", remote: true });

    it("remote only keeps only remote jobs, ignoring the location", () => {
      const out = findCandidates([city, town, remote], student, { ...anyPrefs, remoteOnly: true, location: "Example City" }, NOW);
      expect(out.map((c) => c.id)).toEqual([remote.id]);
    });

    it("a location keeps jobs there plus remote ones when remote is allowed", () => {
      const ids = (prefs: MatchPreferences) => findCandidates([city, town, remote], student, prefs, NOW).map((c) => c.id).sort();
      expect(ids({ ...anyPrefs, location: "example city" })).toEqual([city.id, remote.id].sort());
      expect(ids({ ...anyPrefs, location: "Example City", includeRemote: false })).toEqual([city.id]);
    });

    it("no location and remote not allowed keeps only on-site jobs", () => {
      const out = findCandidates([city, remote], student, { ...anyPrefs, includeRemote: false }, NOW);
      expect(out.map((c) => c.id)).toEqual([city.id]);
    });

    it("filters by role kind, letting unknown kinds through unless only internships are wanted", () => {
      const intern = posting({ roleKind: "internship" });
      const full = posting({ roleKind: "full_time" });
      const unknown = posting({ roleKind: null });
      const ids = (roleKinds: MatchPreferences["roleKinds"]) =>
        findCandidates([intern, full, unknown], student, { ...anyPrefs, roleKinds }, NOW).map((c) => c.id).sort();
      expect(ids([])).toEqual([intern.id, full.id, unknown.id].sort());
      expect(ids(["internship"])).toEqual([intern.id]);
      expect(ids(["full_time"])).toEqual([full.id, unknown.id].sort());
      expect(ids(["internship", "part_time"])).toEqual([intern.id, unknown.id].sort());
    });
  });
});

describe("seniority (ordering only)", () => {
  const experienced = profileFromFixture("experienced");

  it("counts only professional experience, not internships or part-time work", () => {
    expect(professionalMonths(student, NOW)).toBeLessThan(36);
    expect(professionalMonths(experienced, NOW)).toBeGreaterThanOrEqual(36);
    const internOnly = { experience: [{ ...experienced.experience[0], title: "Software Intern", roleType: "Internship", startMonth: "2015-01", endMonth: null }] };
    expect(professionalMonths(internOnly, NOW)).toBe(0);
  });

  it("recognises senior titles", () => {
    for (const title of ["Senior Software Engineer", "Staff Engineer", "Sr. Developer", "Engineering Manager", "Lead Data Analyst", "Principal Architect"]) {
      expect(isSeniorTitle(title), title).toBe(true);
    }
    for (const title of ["Software Engineering Intern", "Junior Developer", "Data Analyst", "Leadership Program Intern"]) {
      expect(isSeniorTitle(title), title).toBe(false);
    }
  });

  it("recognises entry-level titles, including level one, but not the pronoun I", () => {
    for (const title of ["Software Engineering Intern", "Junior Developer", "Jr. AI Engineer", "Software Engineer I, Commerce", "Engineer 1", "Working Student – Data", "Analyst, Early Career", "New Grad Software Engineer"]) {
      expect(isEntryTitle(title), title).toBe(true);
    }
    for (const title of ["Software Engineer", "Software Engineer II", "Senior Engineer", "Data Scientist", "Information Security Engineer"]) {
      expect(isEntryTitle(title), title).toBe(false);
    }
  });

  it("puts well-matching entry-level titles first for a junior profile, and weak ones don't jump ahead", () => {
    const strong = posting({ title: "Full Stack Engineer", description: "TypeScript, React, SQL, Node.js, PostgreSQL, Python and Git." });
    const intern = posting({ title: "Software Engineering Intern", description: "TypeScript, React and SQL." });
    const weakIntern = posting({ title: "Marketing Intern", description: "Some Git." });
    const order = findCandidates([strong, weakIntern, intern], student, anyPrefs, NOW).map((c) => c.id);
    expect(order[0]).toBe(intern.id);
    expect(order.indexOf(strong.id)).toBeLessThan(order.indexOf(weakIntern.id));
  });

  it("ranks senior titles last for a profile without three years of professional experience, without changing their score", () => {
    const senior = posting({ title: "Senior TypeScript Engineer", description: "TypeScript, React, SQL and Node.js every day." });
    const junior = posting({ title: "Software Engineer", description: "Build things with TypeScript." });
    const forStudent = findCandidates([senior, junior], student, anyPrefs, NOW);
    expect(forStudent.map((c) => c.id)).toEqual([junior.id, senior.id]);
    expect(forStudent[1].codeScore).toBe(codeScore(senior, buildTerms(student)));
    // The same skills with over three years of professional work: ranked by score alone.
    const seasoned = { ...student, experience: experienced.experience };
    expect(professionalMonths(seasoned, NOW)).toBeGreaterThanOrEqual(36);
    const forSeasoned = findCandidates([senior, junior], seasoned, anyPrefs, NOW);
    expect(forSeasoned).toHaveLength(2);
    expect(forSeasoned.map((c) => c.codeScore)).toEqual([...forSeasoned.map((c) => c.codeScore)].sort((a, b) => b - a));
  });
});
