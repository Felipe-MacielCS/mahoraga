// The key that makes two skill names the same skill (FR-019a, research.md §R9):
// trimmed, lowercased, inner whitespace collapsed. Stored as skills.name_key,
// which is unique per user. Throws "REQUIRED" for a name that is only spaces.

export function skillKey(name: string): string {
  const key = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (key === "") throw new Error("REQUIRED");
  return key;
}
