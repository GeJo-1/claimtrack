/**
 * ============================================================
 * FILE: client/src/components/ApiStatus.tsx
 * PURPOSE: TEMPORARY badge that shows whether the website can reach the API.
 * USED BY: client/src/pages/DesignGallery.tsx. Removed before final hand-over.
 * HOW IT WORKS (plain English): 1) asks /api/health when the page opens
 *   2) shows "checking", "connected" or "offline" 3) when connected it lists the
 *   roles the SERVER reported, labelled with names from the SHARED package,
 *   proving the website, API and shared package all work together.
 * RELATED REQUIREMENT: Section 3: monorepo with shared package
 * ============================================================
 */

import { useEffect, useState } from 'react';
import { ROLE_LABELS, type Role } from '@claimtrack/shared';
import { Icon } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Types
// ------------------------------------------------------------
type Status = { kind: 'checking' } | { kind: 'connected'; roles: Role[] } | { kind: 'offline' };

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------

/** Draws the connection badge. */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>({ kind: 'checking' });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('bad response');
        return response.json() as Promise<{ roles: Role[] }>;
      })
      .then((data) => setStatus({ kind: 'connected', roles: data.roles }))
      .catch(() => {
        if (!controller.signal.aborted) setStatus({ kind: 'offline' });
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="mt-5 inline-flex max-w-full flex-col gap-1 rounded-card border border-line bg-card px-4 py-3 shadow-rest">
      <p className="flex items-center gap-2 font-semibold">
        <Icon
          name={
            status.kind === 'connected' ? 'check' : status.kind === 'offline' ? 'warning' : 'clock'
          }
          weight="duotone"
          className={
            status.kind === 'connected'
              ? 'text-status-settled'
              : status.kind === 'offline'
                ? 'text-danger'
                : 'text-ink'
          }
        />
        {status.kind === 'connected'
          ? 'API connected'
          : status.kind === 'offline'
            ? 'API offline'
            : 'Checking API…'}
      </p>
      {status.kind === 'connected' ? (
        <p className="text-sm text-ink/70">
          Roles: {status.roles.map((role) => ROLE_LABELS[role]).join(' · ')}
        </p>
      ) : null}
    </div>
  );
}
