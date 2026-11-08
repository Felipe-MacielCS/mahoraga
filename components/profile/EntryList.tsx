"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteEntry, reorder } from "@/app/actions/profile";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { EntryKind } from "@/lib/profile/schemas";
import { DeleteConfirm } from "./DeleteConfirm";
import { ReorderButtons } from "./ReorderButtons";

// A list of saved entries as cards (US3 to US5, US7): a title, a secondary
// line, bullets and skill chips, then Edit and Delete. Ordered lists
// (projects) add Move up/down buttons and native drag and drop (research.md §R8).

export type EntryItem = {
  id: string;
  title: string;
  secondary?: string;
  link?: string;
  bullets?: string[];
  chips?: string[];
  /** Extra warning in the delete confirm panel (FR-015). */
  deleteExtra?: string;
};

type EntryListProps = {
  kind: EntryKind;
  items: EntryItem[];
  /** Projects are ordered by the user. */
  ordered?: boolean;
  /** Shown when there are no entries. */
  empty?: string;
  /** Card titles are h3, or h4 when the list sits under an h3 (courses under a school). */
  titleLevel?: 3 | 4;
};

const editPath: Record<EntryKind, string> = {
  experience: "experience",
  education: "education",
  project: "project",
  course: "course",
};

export function EntryList({ kind, items, ordered = false, empty = "Nothing added yet", titleLevel = 3 }: EntryListProps) {
  const Title = titleLevel === 4 ? "h4" : "h3";
  const [dragged, setDragged] = useState<string | null>(null);

  if (items.length === 0) return <p className="m-0 text-body text-fg-2">{empty}</p>;

  const drop = (targetId: string) => {
    if (!dragged || dragged === targetId) return;
    const ids = items.map((item) => item.id).filter((id) => id !== dragged);
    ids.splice(ids.indexOf(targetId), 0, dragged);
    setDragged(null);
    void reorder("project", ids);
  };

  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {items.map((item, index) => (
        <li
          key={item.id}
          draggable={ordered}
          onDragStart={ordered ? () => setDragged(item.id) : undefined}
          onDragOver={ordered ? (event) => event.preventDefault() : undefined}
          onDrop={ordered ? () => drop(item.id) : undefined}
          onDragEnd={ordered ? () => setDragged(null) : undefined}
          className={cn("flex flex-col gap-2 rounded-md bg-surface-1 p-4", ordered && "cursor-grab", dragged === item.id && "opacity-45")}
        >
          <Title className="m-0 text-label text-fg-1">{item.title}</Title>
          {item.secondary ? <p className="m-0 text-small text-fg-2">{item.secondary}</p> : null}
          {item.link ? <p className="m-0 break-all text-small text-fg-2">{item.link}</p> : null}
          {item.bullets && item.bullets.length > 0 ? (
            <ul className="m-0 flex flex-col gap-1 pl-5 text-body text-fg-1">
              {item.bullets.map((bullet, i) => (
                <li key={i}>{bullet}</li>
              ))}
            </ul>
          ) : null}
          {item.chips && item.chips.length > 0 ? (
            <ul aria-label="Skills" className="m-0 flex list-none flex-wrap gap-2 p-0">
              {item.chips.map((chip) => (
                <li key={chip} className="rounded-pill bg-surface-2 px-3 py-1 text-small text-fg-1">
                  {chip}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/profile/${editPath[kind]}/${item.id}`}
              aria-label={`Edit ${item.title}`}
              className={buttonClasses("ghost", "sm")}
            >
              Edit
            </Link>
            {ordered ? (
              <ReorderButtons kind="project" id={item.id} name={item.title} isFirst={index === 0} isLast={index === items.length - 1} />
            ) : null}
            <DeleteConfirm name={item.title} extra={item.deleteExtra} onConfirm={() => deleteEntry(kind, item.id, true)} />
          </div>
        </li>
      ))}
    </ul>
  );
}
