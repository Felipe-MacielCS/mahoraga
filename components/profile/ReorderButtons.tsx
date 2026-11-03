"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useRef, useTransition } from "react";
import { moveEntry } from "@/app/actions/profile";
import { IconButton } from "@/components/ui/IconButton";

// Keyboard and touch alternative to dragging (FR-019h, research.md §R8).
// After a move, focus returns to the same button on the moved item (or the
// other one when it reached an end), so repeated presses keep moving it.

type ReorderButtonsProps = {
  kind: "project" | "skill";
  id: string;
  name: string;
  isFirst: boolean;
  isLast: boolean;
};

export function ReorderButtons({ kind, id, name, isFirst, isLast }: ReorderButtonsProps) {
  const [pending, startTransition] = useTransition();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const refocus = useRef<"up" | "down" | null>(null);

  useEffect(() => {
    if (pending || !refocus.current) return;
    const wanted = refocus.current;
    refocus.current = null;
    const buttons = wrapperRef.current?.querySelectorAll<HTMLButtonElement>("button");
    if (!buttons) return;
    const [up, down] = [buttons[0], buttons[1]];
    const target = wanted === "up" ? (up.disabled ? down : up) : down.disabled ? up : down;
    target.focus();
  });

  const move = (direction: "up" | "down") => {
    refocus.current = direction;
    startTransition(async () => {
      await moveEntry(kind, id, direction);
    });
  };

  return (
    <div ref={wrapperRef} className="flex gap-1">
      <IconButton
        label={`Move ${name} up`}
        icon={<ArrowUp strokeWidth={1.75} />}
        size="sm"
        disabled={isFirst || pending}
        onClick={() => move("up")}
      />
      <IconButton
        label={`Move ${name} down`}
        icon={<ArrowDown strokeWidth={1.75} />}
        size="sm"
        disabled={isLast || pending}
        onClick={() => move("down")}
      />
    </div>
  );
}
