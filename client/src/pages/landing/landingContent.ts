/**
 * ============================================================
 * FILE: client/src/pages/landing/landingContent.ts
 * PURPOSE: The words on the landing page, kept apart from the layout.
 * USED BY: client/src/pages/LandingPage.tsx
 * HOW IT WORKS (plain English): plain lists of titles and sentences. Every line describes
 *   something the system really does; nothing here is a statistic or a made-up result.
 * RELATED REQUIREMENT: Goals 1 to 4; Section 4 (roles)
 * ============================================================
 */

import type { IconName } from '@/components/Icon';

export type Point = { icon: IconName; title: string; text: string };

/** The journey of a claim, in plain customer language. */
export const JOURNEY: Point[] = [
  {
    icon: 'send',
    title: 'You submit',
    text: 'Answer a few guided questions, add your documents, and get a reference number straight away.',
  },
  {
    icon: 'search',
    title: 'We review',
    text: 'A claims officer is assigned and starts checking your claim. You can see who and when.',
  },
  {
    icon: 'chat',
    title: 'We ask if needed',
    text: 'If something is missing, you get a clear request with a reply-by date. No guessing.',
  },
  {
    icon: 'clipboard',
    title: 'We assess',
    text: 'The officer assesses the loss and prepares a recommendation, with notes kept on record.',
  },
  {
    icon: 'seal',
    title: 'A person decides',
    text: 'A supervisor confirms the decision. Nothing is decided automatically.',
  },
  {
    icon: 'check',
    title: 'Settlement is recorded',
    text: 'If your claim is approved, the settlement is recorded and you are told at once.',
  },
];

/** Who uses the system. */
export const ROLES_INFO: Point[] = [
  {
    icon: 'user',
    title: 'Customers',
    text: 'Start claims, upload documents, follow every step and reply to requests.',
  },
  {
    icon: 'clipboard',
    title: 'Claims officers',
    text: 'Review claims, request information, add notes and recommend a decision.',
  },
  {
    icon: 'seal',
    title: 'Supervisors',
    text: 'Assign work, confirm decisions and watch for claims that are getting stuck.',
  },
  {
    icon: 'shield',
    title: 'Administrators',
    text: 'Manage users and settings. They never see the contents of a claim.',
  },
];

/** How data is protected. */
export const PROTECTIONS: Point[] = [
  {
    icon: 'shield',
    title: 'Only the right people see your claim',
    text: 'You see your own claims. Staff see only what their role allows.',
  },
  {
    icon: 'clipboard',
    title: 'Every action leaves a record',
    text: 'Sign-ins, status changes, downloads and refused requests go into a log that cannot be edited.',
  },
  {
    icon: 'document',
    title: 'Documents are kept private',
    text: 'Files are checked by what they really are, stored privately, and handed out only to people allowed to see them.',
  },
  {
    icon: 'seal',
    title: 'You agree before we collect',
    text: 'We record when you accepted the privacy notice, and which version you accepted.',
  },
];
