/**
 * ============================================================
 * FILE: client/src/layouts/CustomerTabBar.test.tsx
 * PURPOSE: Proves the phone tab bar has its four tabs with the right destinations, marks the current page,
 *   says the unread count in words, and is hidden on the claim wizard.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the bar at different web addresses with a fixed unread count and reads
 *   it like a screen reader would (names and "current page" marks). Whether the bar is hidden on a small
 *   or large screen is decided by the style sheet, which these tests do not load; the shell test checks
 *   that the bar is drawn only for customers.
 * RELATED REQUIREMENT: Section 7 (customer bottom tab bar); Goal 2 (accessibility); Section 9 (tests)
 * ============================================================
 */

import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { NotificationsContext } from '@/notifications/notificationsContext';
import { CustomerTabBar } from './CustomerTabBar';
import { tabBarVisible } from './customerTabs';

function renderBar(path: string, unreadCount = 0) {
  return render(
    <NotificationsContext.Provider
      value={{ unreadCount, setUnreadCount: () => undefined, refresh: () => Promise.resolve() }}
    >
      <MemoryRouter initialEntries={[path]}>
        <CustomerTabBar />
      </MemoryRouter>
    </NotificationsContext.Provider>,
  );
}

const bar = () => within(screen.getByRole('navigation', { name: 'Customer tabs' }));

describe('the customer tab bar', () => {
  it('has four tabs that lead to the right pages', () => {
    renderBar('/claims');

    expect(bar().getAllByRole('link')).toHaveLength(4);
    expect(bar().getByRole('link', { name: 'My claims' })).toHaveAttribute('href', '/claims');
    expect(bar().getByRole('link', { name: 'New claim' })).toHaveAttribute('href', '/claims/new');
    expect(bar().getByRole('link', { name: 'Notifications' })).toHaveAttribute(
      'href',
      '/notifications',
    );
    expect(bar().getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/profile');
  });

  it.each([
    ['/claims', 'My claims'],
    ['/claims/abc-123', 'My claims'],
    ['/claims/abc-123/submitted', 'My claims'],
    ['/claims/new', 'New claim'],
    ['/notifications', 'Notifications'],
    ['/profile', 'Profile'],
  ])('marks exactly one tab as the current page at %s', (path, current) => {
    renderBar(path);

    const marked = bar()
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveAccessibleName(current);
  });

  it('says the unread count in words and shows it as a badge', () => {
    renderBar('/claims', 3);

    const tab = bar().getByRole('link', { name: 'Notifications, 3 unread' });
    expect(tab).toHaveTextContent('3');
  });

  it('shows no count when nothing is unread, and 99+ for very large numbers', () => {
    const { unmount } = renderBar('/claims', 0);
    expect(bar().getByRole('link', { name: 'Notifications' })).toBeInTheDocument();
    unmount();

    renderBar('/claims', 150);
    expect(bar().getByRole('link', { name: 'Notifications, 150 unread' })).toHaveTextContent('99+');
  });
});

describe('when the tab bar is shown', () => {
  it.each(['/claims', '/claims/new', '/claims/abc-123', '/notifications', '/profile'])(
    'is shown at %s',
    (path) => {
      expect(tabBarVisible(path)).toBe(true);
    },
  );

  it.each(['/claims/abc-123/edit', '/claims/abc-123/edit/'])(
    'is hidden on the claim wizard at %s',
    (path) => {
      expect(tabBarVisible(path)).toBe(false);
    },
  );
});
