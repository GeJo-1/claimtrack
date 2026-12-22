/**
 * ============================================================
 * FILE: client/src/staff/useStaffData.ts
 * PURPOSE: Loads data for a staff screen and keeps the PREVIOUS answer on screen while a new one loads.
 * USED BY: the staff queue and the work dashboard.
 * HOW IT WORKS (plain English): 1) asks the server for the address and returns the answer
 *   2) when the address changes (a new filter or page) the old table stays visible, slightly
 *   faded, instead of flashing to an empty loading screen, so filtering feels instant
 *   3) "loading" is true until the answer for the NEWEST address has arrived 4) an old request
 *   that finishes late is thrown away 5) "reload" asks again (after taking a claim, for example).
 * RELATED REQUIREMENT: Section 6 (fast, calm staff screens)
 * ============================================================
 */

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';

type Result<T> = { key: string; data?: T | undefined; error?: ApiError | undefined };

/** Takes an API path (such as "/staff/claims?scope=open"); returns the data, loading flag and errors. */
export function useStaffData<T>(path: string) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<Result<T>>();
  const key = `${path}#${version}`;

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<T>(path, controller.signal)
      .then((data) => setResult({ key, data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult((previous) => ({
          key,
          data: previous?.data,
          error:
            error instanceof ApiError
              ? error
              : new ApiError(0, 'UNKNOWN', 'Something went wrong. Please try again.'),
        }));
      });
    return () => controller.abort();
  }, [path, key]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = result?.key === key ? result : undefined;

  return {
    /** The newest answer received, which may be for an earlier address while a new one loads. */
    data: result?.data,
    /** True until the answer for the newest address has arrived. */
    loading: current === undefined,
    error: current?.error,
    reload,
  };
}
