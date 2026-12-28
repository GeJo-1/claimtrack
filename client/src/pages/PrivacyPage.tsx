/**
 * ============================================================
 * FILE: client/src/pages/PrivacyPage.tsx
 * PURPOSE: The privacy notice: what ClaimTrack collects, why, who can see it, how it is protected, and
 *   what a demonstration system cannot yet promise.
 * USED BY: client/src/AppRoutes.tsx (at /privacy, public, inside PublicLayout without section links).
 *   Linked from the register page, both footers and the profile page.
 * HOW IT WORKS (plain English): plain text in short sections, no forms and no data loading, so it opens
 *   instantly for signed-out visitors too. Every sentence describes something the system really does
 *   today (the cookie, the lock-out, the audit log, the file checks). The honest limits are listed
 *   at the end, so nobody is promised a safeguard that does not exist. The notice version shown here is the
 *   same one a customer accepts when registering and the one stored against their account.
 * RELATED REQUIREMENT: Goal 4 (accountability and data protection); Data Protection Act, 2012 (Act 843)
 * ============================================================
 */

import { Link } from 'react-router';
import { PRIVACY_NOTICE_VERSION } from '@claimtrack/shared';
import { brand } from '@/brand.config';
import { Card } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';

// ------------------------------------------------------------
// SECTION 1: The words on the page
// ------------------------------------------------------------
type Section = { id: string; icon: IconName; title: string; intro?: string; points: string[] };

const SECTIONS: Section[] = [
  {
    id: 'collect',
    icon: 'document',
    title: 'What we collect',
    points: [
      'Your name, email address and Ghana phone number, when you create an account.',
      'The answers you give about a claim, and the documents you upload to support it.',
      'The messages you exchange with claims staff, and the decisions recorded on your claim.',
      'When you accepted this notice, and which version of it you accepted.',
      'A record of important actions on your account, such as signing in, a refused sign-in, and changes to your details or password.',
    ],
  },
  {
    id: 'why',
    icon: 'clipboard',
    title: 'Why we use it',
    points: [
      'To receive, review and decide your claims, and to tell you where each claim stands.',
      'To contact you about your claim, for example when staff need more information.',
      'To keep the system safe, and to show who did what and when (accountability).',
      'We do not use your details for advertising, we do not sell them, and there is no analytics or tracking on this site.',
    ],
  },
  {
    id: 'who',
    icon: 'eye',
    title: 'Who can see what',
    points: [
      'You can see your own claims, documents and notifications, and nobody else’s.',
      'Claims officers and supervisors can open any claim, because they need to review it. Every time they open a document, that is recorded.',
      'Administrators manage the system and can see the audit log and summary figures. They do not have permission to open claims or their documents.',
      'Staff accounts are created by an administrator. Nobody can register as staff.',
    ],
  },
  {
    id: 'protect',
    icon: 'shield',
    title: 'How it is protected',
    points: [
      'Passwords are never stored. Only a one-way scrambled form is kept (Argon2id), so even the system cannot read your password.',
      'Signing in uses one cookie, named ct_session. The website’s code cannot read it, and it is sent only to this site.',
      'You are signed out after 45 minutes without activity, and after 8 hours in any case.',
      'After 5 wrong passwords in a row an account is locked for 15 minutes. Sign-in errors are deliberately vague, so nobody can use them to find out who has an account.',
      'Uploaded documents are kept in private storage, are checked to be a real PDF or image of an allowed size, and can be opened only by you and by claims staff.',
      'The audit log is append-only. Entries cannot be edited or deleted, even by an administrator.',
    ],
  },
  {
    id: 'cookies',
    icon: 'user',
    title: 'Cookies and your browser',
    points: [
      'The sign-in cookie above is the only cookie. There are no advertising or tracking cookies.',
      'Your light or dark theme choice is saved in your browser only (local storage). It is never sent to the server.',
    ],
  },
  {
    id: 'rights',
    icon: 'seal',
    title: 'Your rights',
    points: [
      'You can see your own details on your profile page, and correct your name and phone number there.',
      'You can change your password at any time. Doing so signs you out everywhere else.',
      'Under Act 843 you may also ask to see, correct or delete your information. In this demonstration there is no form for deletion requests.',
    ],
  },
];

const LIMITS: string[] = [
  'This is a student demonstration with made-up data. Please do not enter real personal information.',
  'Messages that look like emails or text messages are shown inside the system only. No real email or SMS is sent.',
  'There is no retention schedule yet, so nothing is deleted automatically, and there is no self-service account deletion.',
  'There is no email verification and no “forgot my password” feature yet.',
  'Uploaded files are checked by type and size, but they are not scanned for viruses.',
  'This notice has been written to follow the principles of Act 843, but it has not been reviewed by a lawyer.',
];

// ------------------------------------------------------------
// SECTION 2: The page
// ------------------------------------------------------------

/** Draws the privacy notice. */
export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="eyebrow">Privacy notice</p>
      <h1 className="mt-2 text-h1 sm:text-display">How {brand.name} treats your information</h1>
      <p className="mt-3 text-lg text-ink/80">
        Plain words, and only what is true today. This is version {PRIVACY_NOTICE_VERSION} of the
        notice, written around the Data Protection Act, 2012 (Act 843).
      </p>

      <nav aria-label="On this page" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {[...SECTIONS, { id: 'limits', title: 'What this demo cannot promise' }].map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="inline-flex min-h-11 items-center rounded-control border border-line px-4 text-sm font-semibold hover:bg-ink/5"
              >
                {item.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-8 grid gap-5">
        {SECTIONS.map((section) => (
          <Card key={section.id} id={section.id} className="scroll-mt-24">
            <h2 className="flex items-center gap-3 text-h2">
              <Icon name={section.icon} size={26} weight="duotone" accent />
              {section.title}
            </h2>
            <ul className="mt-4 grid list-disc gap-2.5 pl-5 text-ink/85 marker:text-brand">
              {section.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </Card>
        ))}

        <Card id="limits" tone="glass" className="scroll-mt-24 border-l-4 border-l-brand">
          <h2 className="flex items-center gap-3 text-h2">
            <Icon name="warning" size={26} weight="duotone" accent />
            What this demo cannot promise
          </h2>
          <p className="mt-3 text-ink/80">
            A real insurer would need more than this prototype has. We would rather say so than
            pretend.
          </p>
          <ul className="mt-4 grid list-disc gap-2.5 pl-5 text-ink/85 marker:text-brand">
            {LIMITS.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </Card>
      </div>

      <p className="mt-8 text-ink/80">
        Signed in? You can see and correct your details on your{' '}
        <Link to="/profile" className="font-semibold underline underline-offset-4">
          profile page
        </Link>
        .
      </p>
    </div>
  );
}
