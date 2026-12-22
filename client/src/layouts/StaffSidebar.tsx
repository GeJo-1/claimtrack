/**
 * ============================================================
 * FILE: client/src/layouts/StaffSidebar.tsx
 * PURPOSE: The left-hand menu for claims officers and supervisors (wide screens only).
 * USED BY: client/src/layouts/AppShell.tsx (staff roles only).
 * HOW IT WORKS (plain English): 1) lists the staff pages with an icon and a name 2) the small
 *   arrow button at the bottom collapses it to icons only, to give the claim table more room, and
 *   the choice is remembered in this browser 3) when collapsed the names stay available to screen
 *   readers and as tooltips 4) below 1024 px wide the sidebar is hidden and the same links appear
 *   in the header (AppShell shows them), so phones and tablets keep a simple top menu.
 * RELATED REQUIREMENT: Section 5.3 (collapsible left sidebar for staff roles); Goal 2 (accessibility)
 * ============================================================
 */

import { useState } from 'react';
import { NavLink } from 'react-router';
import { Icon, type IconName } from '@/components/Icon';
import { cn } from '@/lib/cn';

// ------------------------------------------------------------
// SECTION 1: The staff pages
// ------------------------------------------------------------
export type StaffNavItem = { to: string; label: string; icon: IconName; end?: boolean };

/** The staff menu. Later steps add the supervisor pages here. */
export const STAFF_NAV: StaffNavItem[] = [
  { to: '/staff', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/staff/claims', label: 'Claims queue', icon: 'queue' },
];

// ------------------------------------------------------------
// SECTION 2: Remembering the collapsed state
// ------------------------------------------------------------
const STORAGE_KEY = 'claimtrack.staffSidebarCollapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false; // storage blocked: simply start open
  }
}

function saveCollapsed(value: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
  } catch {
    // nothing to do: the choice just will not be remembered
  }
}

// ------------------------------------------------------------
// SECTION 3: The sidebar
// ------------------------------------------------------------
export function StaffSidebar() {
  const [collapsed, setCollapsed] = useState(readCollapsed);

  function toggle(): void {
    setCollapsed((previous) => {
      saveCollapsed(!previous);
      return !previous;
    });
  }

  return (
    <aside
      aria-label="Staff menu"
      className={cn(
        'sticky top-17 hidden h-[calc(100dvh-4.25rem)] shrink-0 flex-col border-r border-line bg-linear-to-b from-card/80 to-well/70 py-4 shadow-[inset_-1px_0_0_var(--lit)] lg:flex',
        collapsed ? 'w-18 px-2' : 'w-60 px-3',
      )}
    >
      <nav aria-label="Staff pages" className="flex flex-1 flex-col gap-1">
        <p className={cn('eyebrow mb-2 px-3', collapsed && 'sr-only')}>Workspace</p>
        {STAFF_NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            title={collapsed ? item.label : undefined}
            {...(item.end ? { end: true } : {})}
            className={() =>
              cn(
                'ct-nav ct-nav--bar flex min-h-11 items-center gap-3 px-3 text-base font-semibold',
                collapsed ? 'justify-center' : undefined,
              )
            }
          >
            <Icon name={item.icon} size={22} weight="duotone" accent />
            <span className={collapsed ? 'sr-only' : undefined}>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        title={collapsed ? 'Expand menu' : 'Collapse menu'}
        className={cn(
          'ct-nav flex min-h-11 items-center gap-3 px-3 text-base font-medium',
          collapsed ? 'justify-center' : undefined,
        )}
      >
        <Icon name="sidebar" size={22} />
        <span className={collapsed ? 'sr-only' : undefined}>
          {collapsed ? 'Expand menu' : 'Collapse menu'}
        </span>
      </button>
    </aside>
  );
}
