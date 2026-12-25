/**
 * ============================================================
 * FILE: client/src/pages/ReportsPage.tsx
 * PURPOSE: Reports: a one-page summary that prints cleanly, plus the two CSV downloads.
 * USED BY: client/src/AppRoutes.tsx (at /manage/reports, for supervisors and administrators).
 * HOW IT WORKS (plain English): 1) the summary uses the SAME figures as the management dashboard (one
 *   server answer), so the report and the dashboard cannot disagree 2) "Print or save as PDF" opens the
 *   browser's print window; while this page is open, a small print-only style hides the menus and
 *   buttons so only the summary is printed 3) the claims register CSV has one row per submitted claim
 *   (no customer details or amounts) and the audit log CSV carries who, what, when and which claim
 *   4) every figure is a plain count or average of real records, and the page says what is NOT here: no
 *   savings, no time-saved and no forecasts 5) the summary carries the prototype notice and the time it
 *   was produced.
 * RELATED REQUIREMENT: Section 5.5 (reports and exports, honest labels); Goal 3 (operational visibility)
 * ============================================================
 */

import { CLAIM_STATUS_LABELS, ROLE_LABELS } from '@claimtrack/shared';
import type { ReactNode } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { Skeleton } from '@/components/Skeleton';
import { formatDateTime } from '@/lib/format';
import type { DashboardData } from '@/manage/types';
import { useStaffData } from '@/staff/useStaffData';

const LINK_BUTTON =
  'ct-btn ct-btn--secondary inline-flex min-h-11 shrink-0 select-none items-center justify-center whitespace-nowrap px-4 font-semibold sm:px-5';

/** While this page is open, printing hides the app's own header, menus and footer, and keeps colours off the paper. */
const PRINT_STYLE = `
@media print {
  header, aside, nav, footer { display: none !important; }
  main { padding: 0 !important; margin: 0 !important; max-width: none !important; }
  body { background: #fff !important; }
}`;

// ------------------------------------------------------------
// SECTION 1: Small table pieces
// ------------------------------------------------------------
function Table({
  caption,
  head,
  children,
}: {
  caption: string;
  head: [string, string];
  children: ReactNode;
}) {
  return (
    <table className="w-full border-collapse text-left">
      <caption className="mb-1 text-left text-h3">{caption}</caption>
      <thead>
        <tr className="border-b border-line text-sm text-ink/70">
          <th scope="col" className="py-1.5 pr-3 font-semibold">
            {head[0]}
          </th>
          <th scope="col" className="py-1.5 text-right font-semibold">
            {head[1]}
          </th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <tr className="border-b border-line/60 last:border-0">
      <th scope="row" className="py-1.5 pr-3 font-normal">
        {label}
      </th>
      <td className="tabular py-1.5 text-right font-semibold">{value}</td>
    </tr>
  );
}

// ------------------------------------------------------------
// SECTION 2: The page
// ------------------------------------------------------------
export default function ReportsPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useStaffData<DashboardData>('/staff/dashboard');

  return (
    <div className="grid gap-6">
      <style>{PRINT_STYLE}</style>

      <div className="print:hidden">
        <p className="eyebrow">Management</p>
        <h1 className="text-h1">Reports</h1>
        <p className="mt-1 max-w-2xl text-ink/70">
          A printable summary and two files that open in Excel. All figures are counts of real
          records.
        </p>
      </div>

      <section aria-label="Downloads and printing" className="print:hidden">
        <Card className="grid gap-3">
          <h2 className="text-h3">Take it with you</h2>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => window.print()} disabled={data === undefined}>
              Print or save as PDF
            </Button>
            <a href="/api/staff/reports/claims.csv" download className={LINK_BUTTON}>
              Claims register (CSV)
            </a>
            <a href="/api/audit/export" download className={LINK_BUTTON}>
              Audit log (CSV)
            </a>
          </div>
          <ul className="grid gap-1 text-sm text-ink/70">
            <li>
              The claims register has one row per submitted claim. It has no customer names, contact
              details or amounts.
            </li>
            <li>
              The audit log file holds up to 5,000 of the newest entries. Use the Audit log screen
              to filter it first.
            </li>
            <li>
              Nothing here shows savings, time saved or forecasts: the prototype only counts what it
              recorded.
            </li>
          </ul>
        </Card>
      </section>

      {data === undefined && error === undefined ? (
        <div role="status" aria-label="Loading the report" className="grid gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </div>
      ) : data === undefined ? (
        <ErrorState onRetry={reload} />
      ) : (
        <article
          aria-label="Management summary"
          className={loading ? 'opacity-60 transition-opacity' : undefined}
        >
          <Card className="grid gap-6 print:border-0 print:shadow-none">
            <div className="grid gap-1 border-b border-line pb-3">
              <h2 className="text-h2">ClaimTrack management summary</h2>
              <p className="text-ink/70">
                Produced {formatDateTime(data.generatedAt)}
                {user ? ` for ${ROLE_LABELS[user.role]}` : ''}. Prototype: synthetic data only.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Table caption="Headline figures" head={['Measure', 'Value']}>
                <Row label="Submitted claims" value={data.kpis.total} />
                <Row label="Open claims" value={data.kpis.open} />
                <Row label="Received in the last 7 days" value={data.kpis.newThisWeek} />
                <Row
                  label="Average age of open claims (days)"
                  value={data.kpis.avgOpenAgeDays === null ? 'None open' : data.kpis.avgOpenAgeDays}
                />
                <Row label="Not yet assigned" value={data.kpis.unassigned} />
                <Row label="Awaiting a decision" value={data.kpis.awaitingDecision} />
                <Row label="Waiting on customers" value={data.kpis.waitingOnCustomer} />
                <Row label="At risk of a NIC deadline" value={data.kpis.atRisk} />
              </Table>

              <Table caption="NIC deadlines running" head={['Position', 'Claims']}>
                <Row label="On track" value={data.sla.green} />
                <Row label="Getting close" value={data.sla.amber} />
                <Row label="Urgent" value={data.sla.red} />
                <Row label="Overdue" value={data.sla.overdue} />
              </Table>

              <Table caption="Claims by status" head={['Status', 'Claims']}>
                {data.byStatus.map((item) => (
                  <Row
                    key={item.status}
                    label={CLAIM_STATUS_LABELS[item.status]}
                    value={item.count}
                  />
                ))}
              </Table>

              <Table caption="Claims by type" head={['Type', 'Claims']}>
                {data.byType.map((item) => (
                  <Row key={item.code} label={item.name} value={item.count} />
                ))}
              </Table>

              <Table caption="Age of open claims" head={['Days since submission', 'Claims']}>
                {data.ageing.map((item) => (
                  <Row key={item.key} label={item.label} value={item.count} />
                ))}
              </Table>

              <Table caption="Open claims per person" head={['Person', 'Open claims']}>
                {data.workload.people.map((person) => (
                  <Row
                    key={person.id}
                    label={`${person.name} (${ROLE_LABELS[person.role]})`}
                    value={person.openClaims}
                  />
                ))}
                <Row label="Unassigned" value={data.workload.unassigned} />
              </Table>
            </div>

            <p className="border-t border-line pt-3 text-sm text-ink/70">
              Every figure is a count or average of records in ClaimTrack at the time above. Open
              means the insurer still has work to do; drafts are never counted. NIC deadlines follow
              the rules set in the SLA monitor.
            </p>
          </Card>
        </article>
      )}
    </div>
  );
}
