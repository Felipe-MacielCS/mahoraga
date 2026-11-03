"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { discardDraft, saveDraft } from "@/app/actions/profile";
import type { DraftValue, DraftValues } from "@/lib/profile/schemas";

// Auto-save for profile forms (FR-012c, FR-016, research.md §R3,
// contracts/profile-actions.md "Client behavior").
// - Saves 1.5 s after the last change (the spec allows up to 3 s).
// - At most one save in flight; newer values wait and go next.
// - On failure: retry after 2, 4, 8 s, then every 15 s, and when back online.
// - Warns before leaving only while a change hasn't been saved.

export type DraftStatus = "idle" | "saving" | "saved" | "error";

const DEBOUNCE_MS = 1500;
const RETRY_MS = [2000, 4000, 8000];
const RETRY_LATER_MS = 15000;

export function useDraft<V extends DraftValues>(formKey: string, initialValues: V, savedValues: V = initialValues) {
  const [values, setValuesState] = useState<V>(initialValues);
  const [status, setStatus] = useState<DraftStatus>("idle");

  const valuesRef = useRef(values);
  const unsent = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failures = useRef(0);
  const stopped = useRef(false);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  // The save loop lives in a ref so it can call itself (retry, queued values)
  // without a hook referencing itself.
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const flush = useCallback(() => flushRef.current(), []);

  useEffect(() => {
    flushRef.current = async () => {
      if (stopped.current || !unsent.current) return;
      if (inFlight.current) {
        // A save is running; the newest values go once it finishes.
        await inFlight.current;
        return flushRef.current();
      }
      const sending = valuesRef.current;
      unsent.current = false;
      setStatus("saving");
      const attempt = (async () => {
        let saved = false;
        try {
          saved = (await saveDraft(formKey, sending)).ok;
        } catch {
          saved = false;
        }
        if (stopped.current) return;
        if (saved) {
          failures.current = 0;
          setStatus(unsent.current ? "saving" : "saved");
        } else {
          unsent.current = true;
          setStatus("error");
          const delay = RETRY_MS[failures.current] ?? RETRY_LATER_MS;
          failures.current += 1;
          clearTimer();
          timer.current = setTimeout(() => void flushRef.current(), delay);
        }
      })();
      inFlight.current = attempt;
      await attempt;
      inFlight.current = null;
      if (unsent.current && failures.current === 0) return flushRef.current();
    };
  }, [formKey]);

  const schedule = useCallback(() => {
    stopped.current = false;
    unsent.current = true;
    failures.current = 0;
    clearTimer();
    timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
  }, [flush]);

  const setValues = useCallback(
    (next: V | ((current: V) => V)) => {
      setValuesState((current) => {
        const resolved = typeof next === "function" ? (next as (c: V) => V)(current) : next;
        valuesRef.current = resolved;
        return resolved;
      });
      schedule();
    },
    [schedule],
  );

  const setField = useCallback(
    (name: keyof V & string, value: DraftValue) => setValues((current) => ({ ...current, [name]: value })),
    [setValues],
  );

  /**
   * Call before submitting the real entry. Saves any pending change as a draft
   * right away (so the typing survives if the submit never completes, e.g. the
   * user navigates away), waits for it, then pauses auto-save so a late draft
   * can't reappear after the real save deletes it.
   */
  const settle = useCallback(async () => {
    clearTimer();
    if (unsent.current) {
      failures.current = 0;
      await flush();
    } else if (inFlight.current) {
      await inFlight.current;
    }
    stopped.current = true;
    unsent.current = false;
    clearTimer();
  }, [flush]);

  /** After a save is refused (field errors), keep auto-saving what's in the form. */
  const resume = useCallback(() => {
    schedule();
  }, [schedule]);

  /** "Discard changes": delete the draft and show the saved values again. */
  const discard = useCallback(async () => {
    await settle();
    await discardDraft(formKey);
    valuesRef.current = savedValues;
    setValuesState(savedValues);
    setStatus("idle");
  }, [formKey, savedValues, settle]);

  // Retry as soon as the connection is back.
  useEffect(() => {
    const onOnline = () => {
      if (unsent.current) {
        failures.current = 0;
        void flush();
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flush]);

  // FR-016: warn only while the latest change isn't saved.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (unsent.current || inFlight.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => clearTimer, []);

  const differsFromSaved = JSON.stringify(values) !== JSON.stringify(savedValues);

  return { values, setField, setValues, status, settle, resume, discard, differsFromSaved };
}
