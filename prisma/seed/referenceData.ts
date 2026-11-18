/**
 * ============================================================
 * FILE: prisma/seed/referenceData.ts
 * PURPOSE: Loads the data the system needs to run: claim types, document checklists,
 *          NIC deadline rules and Ghana public holidays.
 * USED BY: prisma/seed.ts.
 * HOW IT WORKS (plain English): uses "upsert" (update if it exists, otherwise
 *   create) so running the seed twice never creates duplicates.
 * RELATED REQUIREMENT: Section 5.1 claim types and checklists; Section 5.6 (1) and (2)
 * ============================================================
 */

import { DEFAULT_SLA_RULES } from '@claimtrack/shared';
import type { PrismaClient } from '../../server/src/generated/prisma/client';

// ------------------------------------------------------------
// SECTION 1: Claim types and their required documents
// What it does: each type has a code, a name, an icon key and a checklist.
// Why: the checklist drives the upload screen ("3 of 5 documents uploaded").
// Each document is [name, description, isRequired].
// ------------------------------------------------------------
type DocSpec = [name: string, description: string, isRequired: boolean];
type TypeSpec = { code: string; name: string; description: string; icon: string; docs: DocSpec[] };

const CLAIM_TYPES: TypeSpec[] = [
  {
    code: 'MOTOR_OWN_DAMAGE',
    name: 'Motor – own damage',
    description: 'Damage to your own vehicle, for example after an accident.',
    icon: 'motor',
    docs: [
      ['Police report', 'Report from the Ghana Police Service about the accident.', true],
      ['Photos of the damage', 'Clear photos of every damaged part.', true],
      ['Repair estimate', 'A written estimate from a garage.', true],
      ['Driving licence (copy)', 'A copy of the licence of the driver at the time.', true],
      ['Vehicle registration document', 'Proof that the vehicle is registered to you.', true],
      ['Witness statement', 'Optional: a statement from anyone who saw what happened.', false],
    ],
  },
  {
    code: 'MOTOR_THIRD_PARTY',
    name: 'Motor – third party',
    description: 'Injury or damage caused to another person or their property by your vehicle.',
    icon: 'motor',
    docs: [
      ['Police report', 'Report from the Ghana Police Service about the accident.', true],
      ['Photos of the scene and vehicles', 'Photos showing all vehicles and the scene.', true],
      ['Driving licence (copy)', 'A copy of the licence of the driver at the time.', true],
      ['Vehicle registration document', 'Proof that the vehicle is registered to you.', true],
      [
        'Third-party claim letter or details',
        'The other party’s claim or their contact details.',
        true,
      ],
      ['Witness statement', 'Optional: a statement from anyone who saw what happened.', false],
    ],
  },
  {
    code: 'FIRE_PROPERTY',
    name: 'Fire and property',
    description: 'Loss or damage to buildings or contents caused by fire or other insured events.',
    icon: 'fire',
    docs: [
      ['Fire service report', 'Report from the Ghana National Fire Service.', true],
      ['Photos of the damage', 'Clear photos of the damaged areas and items.', true],
      ['Proof of ownership', 'Title, lease or receipts for the damaged property.', true],
      [
        'Estimate or valuation of the loss',
        'A written estimate of repair or replacement cost.',
        true,
      ],
      ['Ghana Card (copy)', 'A copy of your Ghana Card.', true],
      [
        'Photos from before the incident',
        'Optional: photos showing the property before it was damaged.',
        false,
      ],
    ],
  },
  {
    code: 'THEFT_BURGLARY',
    name: 'Theft / burglary',
    description: 'Items stolen from your home or business.',
    icon: 'theft',
    docs: [
      ['Police report', 'Report from the Ghana Police Service about the theft.', true],
      ['List of stolen items with values', 'Each item and what it was worth.', true],
      ['Proof of ownership', 'Receipts, photos or serial numbers for the stolen items.', true],
      ['Ghana Card (copy)', 'A copy of your Ghana Card.', true],
      ['Photos of forced entry', 'Optional: photos of broken doors, windows or locks.', false],
    ],
  },
  {
    code: 'MARINE_GOODS',
    name: 'Marine / goods in transit',
    description: 'Loss or damage to goods while they are being shipped or transported.',
    icon: 'marine',
    docs: [
      ['Bill of lading or consignment note', 'The transport document for the shipment.', true],
      ['Commercial invoice', 'The seller’s invoice showing the value of the goods.', true],
      ['Survey or damage report', 'An independent report on the loss or damage.', true],
      ['Photos of the damaged goods', 'Clear photos of the goods and their packaging.', true],
      ['Notice of loss to the carrier', 'Your written notice to the transport company.', true],
    ],
  },
  {
    code: 'PERSONAL_ACCIDENT',
    name: 'Personal accident',
    description: 'Injury to a person caused by an accident.',
    icon: 'accident',
    docs: [
      ['Medical report', 'A report from the treating doctor or hospital.', true],
      ['Hospital bills and receipts', 'Proof of treatment costs.', true],
      ['Accident statement', 'Your written account of what happened.', true],
      ['Ghana Card (copy)', 'A copy of your Ghana Card.', true],
      ['Police report', 'Optional: if the police were involved.', false],
    ],
  },
  {
    code: 'LIABILITY',
    name: 'Liability',
    description: 'A claim made against you for injury or damage you are legally responsible for.',
    icon: 'liability',
    docs: [
      ['Written claim or demand', 'The letter or message making the claim against you.', true],
      ['Incident report', 'Your own report of what happened.', true],
      ['Photos or other evidence', 'Anything that shows what happened.', true],
      ['Ghana Card (copy)', 'A copy of your Ghana Card.', true],
      ['Relevant contract or agreement', 'Optional: any contract connected to the claim.', false],
    ],
  },
];

// ------------------------------------------------------------
// SECTION 2: Ghana public holidays 2026
// What it does: days that do not count as working days in the SLA clock.
// Why: the Admin can edit this list. Eid dates are provisional (moon sighting).
// ------------------------------------------------------------
const HOLIDAYS_2026: [date: string, name: string][] = [
  ['2026-01-01', 'New Year’s Day'],
  ['2026-01-07', 'Constitution Day'],
  ['2026-03-06', 'Independence Day'],
  ['2026-03-20', 'Eid ul-Fitr (provisional)'],
  ['2026-04-03', 'Good Friday'],
  ['2026-04-06', 'Easter Monday'],
  ['2026-05-01', 'May Day'],
  ['2026-05-27', 'Eid ul-Adha (provisional)'],
  ['2026-08-04', 'Founders’ Day'],
  ['2026-09-21', 'Kwame Nkrumah Memorial Day'],
  ['2026-12-04', 'Farmers’ Day'],
  ['2026-12-25', 'Christmas Day'],
  ['2026-12-26', 'Boxing Day'],
  ['2026-12-28', 'Boxing Day (substitute day)'],
];

// ------------------------------------------------------------
// SECTION 3: Save everything
// ------------------------------------------------------------

/** Writes claim types, checklists, SLA rules and holidays. Safe to run repeatedly. */
export async function seedReferenceData(prisma: PrismaClient): Promise<void> {
  for (const [typeIndex, spec] of CLAIM_TYPES.entries()) {
    const claimType = await prisma.claimType.upsert({
      where: { code: spec.code },
      update: {
        name: spec.name,
        description: spec.description,
        icon: spec.icon,
        sortOrder: typeIndex,
      },
      create: {
        code: spec.code,
        name: spec.name,
        description: spec.description,
        icon: spec.icon,
        sortOrder: typeIndex,
      },
    });
    for (const [docIndex, [name, description, isRequired]] of spec.docs.entries()) {
      await prisma.requiredDocument.upsert({
        where: { claimTypeId_name: { claimTypeId: claimType.id, name } },
        update: { description, isRequired, sortOrder: docIndex },
        create: { claimTypeId: claimType.id, name, description, isRequired, sortOrder: docIndex },
      });
    }
  }

  await prisma.appSetting.upsert({
    where: { key: 'nic_sla' },
    update: {},
    create: { key: 'nic_sla', value: DEFAULT_SLA_RULES },
  });

  for (const [date, name] of HOLIDAYS_2026) {
    const day = new Date(`${date}T00:00:00.000Z`);
    await prisma.publicHoliday.upsert({
      where: { date: day },
      update: { name },
      create: { date: day, name },
    });
  }
}
