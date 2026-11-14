import { NOT_CHECKED_CATEGORIES, type NotCheckedCategory } from "./constants";
import type { ModelOutput } from "./output-schema";
import type { MatchReport } from "./stored-schema";

// The match report shown next to the resume (User Story 2, FR-025 to FR-027).
// The grouping is decided here, not by the model: requirements the profile
// can't record are always "not checked" (FR-026), whatever evidence the model
// claims. Text from the job description stays plain text.

const isNotChecked = (category: string): category is NotCheckedCategory =>
  (NOT_CHECKED_CATEGORIES as readonly string[]).includes(category);

/** Which profile section a missing requirement could be added to (FR-025b). */
function linkCategory(category: string): "skill" | "experience" | "education" | "other" {
  return category === "skill" || category === "experience" || category === "education" ? category : "other";
}

export function buildReport(output: ModelOutput): MatchReport {
  const report: MatchReport = { unmet: [], notChecked: [], suggestions: [] };
  const seen = new Set<string>();
  for (const requirement of output.analysis.requirements) {
    const text = requirement.text.trim();
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    if (isNotChecked(requirement.category)) report.notChecked.push({ text, category: requirement.category });
    else if (requirement.evidence === "none") report.unmet.push({ text, kind: requirement.kind, category: linkCategory(requirement.category) });
  }
  report.suggestions = [...new Set(output.suggestions.map((s) => s.trim()).filter(Boolean))].slice(0, 6);
  return report;
}
