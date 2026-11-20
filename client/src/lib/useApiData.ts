/**
 * ============================================================
 * FILE: client/src/lib/useApiData.ts
 * PURPOSE: A small hook for "load this from the server and show it".
 * USED BY: pages that display data (the temporary home pages now; claim lists later).
 * HOW IT WORKS (plain English): asks the server for a path when the page opens, and gives back
 *   { loading, data, error, reload }. If the person leaves the page before the answer arrives,
 *   the request is cancelled. "reload" asks again.
 * RELATED REQUIREMENT: Section 6.1 (loading and error states)
 * ============================================================
 */

import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from './api';

type Result<T> = { key: string; data?: T; error?: ApiError };

/** Takes an API path (such as "/claims"); returns the loading state, the data or an error. */
export function useApiData<T>(path: string) {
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
        setResult({
          key,
          error:
            error instanceof ApiError
              ? error
              : new ApiError(0, 'UNKNOWN', 'Something went wrong. Please try again.'),
        });
      });
    return () => controller.abort();
  }, [path, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // "Loading" simply means: the newest answer is not for the newest request yet.
  const current = result?.key === key ? result : undefined;
  return { loading: current === undefined, data: current?.data, error: current?.error, reload };
}
