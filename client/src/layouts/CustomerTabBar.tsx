/**
 * ============================================================
 * FILE: client/src/layouts/CustomerTabBar.tsx
 * PURPOSE: The bar of four big tabs at the bottom of a customer's phone screen.
 * USED BY: client/src/layouts/AppShell.tsx (customers only, phones only).
 * HOW IT WORKS (plain English): 1) four tabs (My claims, New claim, Notifications, Profile), each at least
 *   56 pixels tall so a thumb can hit them 2) the tab for the page you are on is tinted, coloured and marked
 *   for screen readers (aria-current), so it is never colour alone 3) the Notifications tab shows the unread
 *   count as a badge, and says it in words ("Notifications, 3 unread") 4) it sits on a frosted glass strip
 *   and respects the safe area at the bottom of modern phones 5) it only exists below 640 px wide ("sm:hidden"):
 *   on larger screens the top menu is used instead. The shell hides the matching top links on phones, so
 *   each destination appears once on any screen size.
 * RELATED REQUIREMENT: Section 7 (customer bottom tab bar on phones); Goal 2 (accessibility, 44 px targets)
 * ============================================================
 */

import { Link, useLocation } from 'react-router';
import { Icon } from '@/components/Icon';
import { useNotifications } from '@/notifications/notificationsContext';
import { CUSTOMER_TABS } from './customerTabs';

/** Draws the bottom tab bar. */
export function CustomerTabBar() {
  const { pathname } = useLocation();
  const { unreadCount } = useNotifications();

  return (
    <nav
      aria-label="Customer tabs"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/85 pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--lit),0_-8px_24px_-16px_color-mix(in_srgb,var(--shadow-tint)_40%,transparent)] backdrop-blur-xl sm:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {CUSTOMER_TABS.map((tab) => {
          const active = tab.isActive(pathname);
          const unread = tab.to === '/notifications' ? unreadCount : 0;
          return (
            <li key={tab.to}>
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className="group relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold text-ink/70 aria-[current=page]:text-brand focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
              >
                <span className="relative grid h-8 w-14 place-items-center rounded-full transition-colors group-aria-[current=page]:bg-brand/15">
                  <Icon name={tab.icon} size={24} weight={active ? 'duotone' : 'regular'} accent />
                  {unread > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent-500 px-1 text-xs font-bold text-ink shadow-[0_0_0_2px_var(--surface-card)]"
                    >
                      {unread > 99 ? '99+' : unread}
                    </span>
                  ) : null}
                </span>
                <span>
                  {tab.label}
                  {unread > 0 ? <span className="sr-only">, {unread} unread</span> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
