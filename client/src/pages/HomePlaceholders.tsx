/**
 * ============================================================
 * FILE: client/src/pages/HomePlaceholders.tsx
 * PURPOSE: TEMPORARY home pages for each role, until the real ones are built.
 * USED BY: client/src/AppRoutes.tsx
 * HOW IT WORKS (plain English): each page greets the person and asks the server for the claims
 *   they are allowed to see. That proves the whole chain works end to end: cookie, role check,
 *   database, and what each role is allowed to see. Replaced in Step 4.6 (customer) and Stage 5
 *   (staff and administrator).
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.3 (claim list)
 * ============================================================
 */

import type { ReactNode } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { useApiData } from '@/lib/useApiData';

type ClaimRow = {
  id: string;
  reference: string | null;
  status: string;
  claimType?: { name: string };
};

const humanise = (status: string): string => {
  const text = status.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h1 className="text-h1">{title}</h1>
      <div className="mt-4 grid gap-4">{children}</div>
    </section>
  );
}

function Loading() {
  return (
    <p role="status" className="flex items-center gap-2 text-ink/70">
      <Icon name="clock" /> Loading…
    </p>
  );
}

function Problem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-card border border-danger/40 bg-danger/10 p-4 text-danger"
    >
      <Icon name="warning" weight="duotone" />
      <span className="font-medium">{message}</span>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** Customer home: their own claims. */
export function CustomerHomePage() {
  const { user } = useAuth();
  const claims = useApiData<{ claims: ClaimRow[] }>('/claims');

  return (
    <Page title="My claims">
      <p className="text-ink/70">
        Welcome, {user?.firstName}. This is a temporary page; the full claims view comes next.
      </p>
      {claims.loading ? <Loading /> : null}
      {claims.error ? <Problem message={claims.error.message} onRetry={claims.reload} /> : null}
      {claims.data ? (
        claims.data.claims.length === 0 ? (
          <p>You have no claims yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line bg-card shadow-rest">
            {claims.data.claims.map((claim) => (
              <li
                key={claim.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <span>
                  <span className="tabular font-mono font-semibold">
                    {claim.reference ?? 'Unfinished draft'}
                  </span>
                  {claim.claimType ? (
                    <span className="text-ink/70"> · {claim.claimType.name}</span>
                  ) : null}
                </span>
                <span className="font-medium">{humanise(claim.status)}</span>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </Page>
  );
}

/** Officer and supervisor home. */
export function StaffHomePage() {
  const { user } = useAuth();
  const claims = useApiData<{ claims: ClaimRow[] }>('/claims');

  return (
    <Page title="Claims workspace">
      <p className="text-ink/70">
        Signed in as {user?.firstName}. The workspace itself is built in Stage 5.
      </p>
      {claims.loading ? <Loading /> : null}
      {claims.error ? <Problem message={claims.error.message} onRetry={claims.reload} /> : null}
      {claims.data ? (
        <p>The server returned {claims.data.claims.length} submitted claims for you to work on.</p>
      ) : null}
    </Page>
  );
}

/** Administrator home. */
export function AdminHomePage() {
  const { user } = useAuth();
  return (
    <Page title="Administration">
      <p className="text-ink/70">
        Signed in as {user?.firstName}. User management, settings and the audit log are built in
        Stage 5. Administrators never see claim contents.
      </p>
    </Page>
  );
}
