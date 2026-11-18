/**
 * ============================================================
 * FILE: prisma/seed/users.ts
 * PURPOSE: Creates the synthetic demo users: 1 admin, 2 supervisors, 4 officers, 8 customers.
 * USED BY: prisma/seed.ts.
 * HOW IT WORKS (plain English): 1) lists invented people with Ghanaian names
 *   2) hashes one shared demo password for each (every hash is different)
 *   3) creates each user, and for customers a profile with consent recorded.
 *   Existing users are left untouched, so re-running never resets passwords.
 *   ALL DATA HERE IS INVENTED. Phone numbers and emails belong to no real person.
 * RELATED REQUIREMENT: Section 8: synthetic seed data only; Section 4: four roles
 * ============================================================
 */

import type { Role } from '@claimtrack/shared';
import type { PrismaClient } from '../../server/src/generated/prisma/client';
import { hashPassword } from '../../server/src/security/password';

// ------------------------------------------------------------
// SECTION 1: The demo password and the people
// What it does: one shared password for every demo account (documented in the README).
// Why: makes live demos easy. It is NOT used outside demo data.
// ------------------------------------------------------------
export const DEMO_PASSWORD = 'ClaimTrack#2026';
const CONSENT_VERSION = '2026-11-v1';

type Person = {
  role: Role;
  first: string;
  last: string;
  email: string;
  phone: string;
  region?: string;
  place?: string;
};

const PEOPLE: Person[] = [
  {
    role: 'ADMIN',
    first: 'Efua',
    last: 'Owusu-Ansah',
    email: 'efua.owusu@claimtrack.demo',
    phone: '0245550101',
  },

  {
    role: 'SUPERVISOR',
    first: 'Kwame',
    last: 'Boateng',
    email: 'kwame.boateng@claimtrack.demo',
    phone: '0245550102',
  },
  {
    role: 'SUPERVISOR',
    first: 'Abena',
    last: 'Serwaa',
    email: 'abena.serwaa@claimtrack.demo',
    phone: '0245550103',
  },

  {
    role: 'CLAIMS_OFFICER',
    first: 'Kofi',
    last: 'Asante',
    email: 'kofi.asante@claimtrack.demo',
    phone: '0245550104',
  },
  {
    role: 'CLAIMS_OFFICER',
    first: 'Akosua',
    last: 'Frimpong',
    email: 'akosua.frimpong@claimtrack.demo',
    phone: '0245550105',
  },
  {
    role: 'CLAIMS_OFFICER',
    first: 'Yaw',
    last: 'Darko',
    email: 'yaw.darko@claimtrack.demo',
    phone: '0245550106',
  },
  {
    role: 'CLAIMS_OFFICER',
    first: 'Adwoa',
    last: 'Nyarko',
    email: 'adwoa.nyarko@claimtrack.demo',
    phone: '0245550107',
  },

  {
    role: 'CUSTOMER',
    first: 'Ama',
    last: 'Mensah',
    email: 'ama.mensah@claimtrack.demo',
    phone: '0245550108',
    region: 'Greater Accra',
    place: 'Adenta',
  },
  {
    role: 'CUSTOMER',
    first: 'Kojo',
    last: 'Appiah',
    email: 'kojo.appiah@claimtrack.demo',
    phone: '0245550109',
    region: 'Ashanti',
    place: 'Ejisu',
  },
  {
    role: 'CUSTOMER',
    first: 'Esi',
    last: 'Quartey',
    email: 'esi.quartey@claimtrack.demo',
    phone: '0245550110',
    region: 'Central',
    place: 'Cape Coast',
  },
  {
    role: 'CUSTOMER',
    first: 'Nana Yaw',
    last: 'Osei',
    email: 'nanayaw.osei@claimtrack.demo',
    phone: '0245550111',
    region: 'Ashanti',
    place: 'Kumasi',
  },
  {
    role: 'CUSTOMER',
    first: 'Selina',
    last: 'Adjei',
    email: 'selina.adjei@claimtrack.demo',
    phone: '0245550112',
    region: 'Western',
    place: 'Takoradi',
  },
  {
    role: 'CUSTOMER',
    first: 'Emmanuel',
    last: 'Tetteh',
    email: 'emmanuel.tetteh@claimtrack.demo',
    phone: '0245550113',
    region: 'Greater Accra',
    place: 'Tema',
  },
  {
    role: 'CUSTOMER',
    first: 'Gifty',
    last: 'Ofori',
    email: 'gifty.ofori@claimtrack.demo',
    phone: '0245550114',
    region: 'Eastern',
    place: 'Koforidua',
  },
  {
    role: 'CUSTOMER',
    first: 'Mohammed',
    last: 'Abdul-Rahman',
    email: 'mohammed.abdulrahman@claimtrack.demo',
    phone: '0245550115',
    region: 'Northern',
    place: 'Tamale',
  },
];

// ------------------------------------------------------------
// SECTION 2: Create the users
// ------------------------------------------------------------

/** Creates any missing demo users. Returns how many exist afterwards. */
export async function seedUsers(prisma: PrismaClient): Promise<number> {
  for (const person of PEOPLE) {
    const exists = await prisma.user.findUnique({ where: { email: person.email } });
    if (exists) continue;

    await prisma.user.create({
      data: {
        email: person.email,
        passwordHash: await hashPassword(DEMO_PASSWORD),
        role: person.role,
        firstName: person.first,
        lastName: person.last,
        phone: person.phone,
        ...(person.role === 'CUSTOMER' && {
          customerProfile: {
            create: {
              address: person.place ?? null,
              region: person.region ?? null,
              consentAcceptedAt: new Date(),
              consentVersion: CONSENT_VERSION,
            },
          },
        }),
      },
    });
  }
  return prisma.user.count();
}
