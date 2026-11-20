/**
 * ============================================================
 * FILE: client/src/claims/useAutosave.ts
 * PURPOSE: Saves a wizard step by itself once its answers are valid, and on demand.
 * USED BY: client/src/claims/StepIncident.tsx and StepDetails.tsx
 * HOW IT WORKS (plain English): 1) the step gives us its current answers and says whether
 *   they are valid yet 2) if they are valid and differ from what is already saved, we wait
 *   1.5 seconds after the last keystroke, then save 3) saves go one after another, never at
 *   the same time, and always send the newest answers 4) "flush" lets the Continue button
 *   save right now and learn whether it worked 5) we report busy, a plain-English problem if
 *   a save fails, and "dirty" (changes not saved yet) so the screen can say what is happening.
 *   Answers that are not valid yet are never sent: the server would refuse them.
 * RELATED REQUIREMENT: Section 5.3 (wizard with auto-save); Section 6.1 (clear feedback)
 * ============================================================
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { messageFor } from '@/lib/api';

// ------------------------------------------------------------
// SECTION 1: Types
// ------------------------------------------------------------
interface AutosaveOptions<T> {
  /** The answers as they are on screen right now. */
  value: T;
  /** True when the answers pass the step's rules. */
  ready: boolean;
  /** What the server already holds for this step, or null if nothing is saved yet. */
  savedValue: T | null;
  /** Sends the answers to the server. Throw (or reject) if it fails. */
  save: (value: T) => Promise<void>;
  delayMs?: number;
}

// ------------------------------------------------------------
// SECTION 2: The hook
// ------------------------------------------------------------

/** Returns { dirty, busy, problem, flush }. */
export function useAutosave<T>({
  value,
  ready,
  savedValue,
  save,
  delayMs = 1500,
}: AutosaveOptions<T>) {
  const snapshot = JSON.stringify(value);
  const [savedKey, setSavedKey] = useState(() => JSON.stringify(savedValue));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Memory that must not cause a redraw when it changes.
  const savedRef = useRef(savedKey);
  const latest = useRef({ value, save });
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));

  // Always remember the newest answers and the newest save function.
  useEffect(() => {
    latest.current = { value, save };
  });

  /** Saves the newest answers (after any save already running). Resolves true if all is saved. */
  const flush = useCallback((): Promise<boolean> => {
    queue.current = queue.current.then(async () => {
      const { value: current, save: saveNow } = latest.current;
      const key = JSON.stringify(current);
      if (key === savedRef.current) return true; // nothing new to send
      setBusy(true);
      try {
        await saveNow(current);
        savedRef.current = key;
        setSavedKey(key);
        setProblem(null);
        return true;
      } catch (error) {
        setProblem(messageFor(error));
        return false;
      } finally {
        setBusy(false);
      }
    });
    return queue.current;
  }, []);

  // Save by itself, a moment after the person stops typing.
  useEffect(() => {
    if (!ready || snapshot === savedKey) return;
    const timer = window.setTimeout(() => {
      void flush();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [ready, snapshot, savedKey, delayMs, flush]);

  return { dirty: snapshot !== savedKey, busy, problem, flush };
}
