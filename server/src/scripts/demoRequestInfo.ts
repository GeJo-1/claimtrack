/**
 * ============================================================
 * FILE: server/src/scripts/demoRequestInfo.ts
 * PURPOSE: A DEMO HELPER that plays the officer: asks the customer for more information on one claim.
 * USED BY: you, from the terminal, to try the customer's reply screen before the staff workspace
 *   (Stage 5) exists. Run:  npx tsx server/src/scripts/demoRequestInfo.ts [CLAIM-REFERENCE]
 *   With no reference it uses Kojo Appiah's most recently changed claim that is "Under review".
 * HOW IT WORKS (plain English): 1) finds the claim 2) checks the move to "Information requested"
 *   is allowed for an officer (the same table the real screen will use) 3) in ONE transaction:
 *   moves the claim, creates the open request, adds the timeline line the customer sees, sends the
 *   customer a notification (the bell) and writes the audit entry. Then reset the demo data with
 *   "npm run db:reset" when you want a clean start. It is a stand-in and goes away when the
 *   officer's own screen is built.
 * RELATED REQUIREMENT: Section 5.3 (information requests, status machine); Section 5.4 (audit)
 * ============================================================
 */

import { canTransition } from '@claimtrack/shared';
import { writeAudit, type AuditActor } from '../audit/writeAudit';
import { prisma } from '../db/prisma';

// ------------------------------------------------------------
// SECTION 1: What the officer "asks"
// ------------------------------------------------------------
const OFFICER_EMAIL = 'kofi.asante@claimtrack.demo';
const CUSTOMER_EMAIL = 'kojo.appiah@claimtrack.demo';
const MESSAGE =
  'Thank you for your claim. Before we can continue, please send us the police report and two clear photos of the damage.';
const ITEMS = ['Police report', 'Two clear photos of the damage'];
const REPLY_WITHIN_DAYS = 7;

const say = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

// ------------------------------------------------------------
// SECTION 2: Do it
// ------------------------------------------------------------
async function main(): Promise<void> {
  const reference = process.argv[2];

  const officer = await prisma.user.findUnique({
    where: { email: OFFICER_EMAIL },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!officer) throw new Error(`The demo officer ${OFFICER_EMAIL} does not exist. Run the seed.`);

  const claim = await prisma.claim.findFirst({
    where: reference
      ? { reference }
      : { customer: { email: CUSTOMER_EMAIL }, status: 'UNDER_REVIEW' },
    orderBy: { statusChangedAt: 'desc' },
    select: { id: true, reference: true, status: true, customerId: true, assignedOfficerId: true },
  });
  if (!claim) {
    say(
      reference
        ? `No claim has the reference ${reference}.`
        : `${CUSTOMER_EMAIL} has no claim that is "Under review". Give a claim reference instead.`,
    );
    process.exitCode = 1;
    return;
  }
  if (!canTransition(claim.status, 'INFORMATION_REQUESTED', 'CLAIMS_OFFICER')) {
    say(
      `${claim.reference ?? claim.id} is "${claim.status}", and an officer cannot ask for information from that status. ` +
        'Choose a claim that is Under review or in Assessment.',
    );
    process.exitCode = 1;
    return;
  }

  const actor: AuditActor = {
    id: officer.id,
    role: 'CLAIMS_OFFICER',
    label: `${officer.firstName} ${officer.lastName}`,
  };
  const from = claim.status;

  await prisma.$transaction(async (tx) => {
    const now = new Date();
    const moved = await tx.claim.updateMany({
      where: { id: claim.id, status: from },
      data: {
        status: 'INFORMATION_REQUESTED',
        statusChangedAt: now,
        assignedOfficerId: claim.assignedOfficerId ?? officer.id,
      },
    });
    if (moved.count === 0) throw new Error('The claim changed while this ran. Try again.');

    await tx.informationRequest.create({
      data: {
        claimId: claim.id,
        requestedById: officer.id,
        message: MESSAGE,
        requestedItems: ITEMS,
        replyByDate: new Date(now.getTime() + REPLY_WITHIN_DAYS * 86_400_000),
      },
    });
    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'INFO_REQUESTED',
        message: `We need more information from you: ${ITEMS.join(', ')}.`,
        visibleToCustomer: true,
        fromStatus: from,
        toStatus: 'INFORMATION_REQUESTED',
        actorId: officer.id,
        createdAt: now,
      },
    });
    await tx.notification.create({
      data: {
        userId: claim.customerId,
        claimId: claim.id,
        type: 'INFO_REQUESTED',
        title: 'We need more information',
        body: `Your claim ${claim.reference ?? ''} is waiting for your reply. Open it to see what we need.`,
      },
    });
    await writeAudit(tx, {
      action: 'INFO_REQUESTED',
      actor,
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'Claim',
      entityId: claim.id,
      before: { status: from },
      after: { status: 'INFORMATION_REQUESTED' },
      detail: `${ITEMS.join(', ')} (demo helper)`,
    });
  });

  say(`Done. ${claim.reference ?? claim.id} now waits for the customer's reply.`);
  say(`Sign in as ${CUSTOMER_EMAIL} and open that claim (or follow the bell).`);
}

main()
  .catch((error: unknown) => {
    say(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
