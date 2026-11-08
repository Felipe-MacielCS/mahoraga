"use client";

import { useRouter } from "next/navigation";
import { deleteEntry } from "@/app/actions/profile";
import type { EntryKind } from "@/lib/profile/schemas";
import { DeleteConfirm } from "./DeleteConfirm";

// Delete on an entry's own page: after confirming, go back to the profile.

export function EntryDelete({ kind, id, name, extra }: { kind: EntryKind; id: string; name: string; extra?: string }) {
  const router = useRouter();
  return (
    <DeleteConfirm
      name={name}
      extra={extra}
      onConfirm={() => deleteEntry(kind, id, true)}
      onDeleted={() => router.push(`/profile#${kind === "project" ? "projects" : kind === "course" ? "transcript" : kind}`)}
    />
  );
}
