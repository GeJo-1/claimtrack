/**
 * ============================================================
 * FILE: prisma/seed/claimData.ts
 * PURPOSE: The invented words and numbers used to make synthetic claims look realistic.
 * USED BY: prisma/seed/claimBuilder.ts.
 * HOW IT WORKS (plain English): lists of incident descriptions, places, notes
 *   and reasons. ALL TEXT IS INVENTED. No real person, plate, policy or incident.
 * RELATED REQUIREMENT: Section 8: synthetic seed data only (invented Ghanaian names,
 *   phone numbers, plates, locations)
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: Per claim type
// ------------------------------------------------------------
export type TypeProfile = {
  policyPrefix: string;
  hasVehicle: boolean;
  lossRange: [min: number, max: number];
  descriptions: string[];
};

export const TYPE_PROFILES: Record<string, TypeProfile> = {
  MOTOR_OWN_DAMAGE: {
    policyPrefix: 'MTR',
    hasVehicle: true,
    lossRange: [3000, 45000],
    descriptions: [
      'Another vehicle reversed into the front left of my car. The bumper, headlight and bonnet are damaged.',
      'My car skidded on a wet road and hit a concrete barrier. The front bumper and radiator are damaged.',
      'My parked car was hit overnight. There is a large dent and a broken tail light on the rear right side.',
    ],
  },
  MOTOR_THIRD_PARTY: {
    policyPrefix: 'MTR',
    hasVehicle: true,
    lossRange: [2000, 80000],
    descriptions: [
      'I hit the back of a taxi at a junction. The taxi’s bumper and boot are damaged and the driver has neck pain.',
      'My car rolled slightly at a stop and hit a shop gate, causing damage to the gate and a parked motorbike.',
      'While turning, my vehicle scraped a private car. The other driver is asking for repair costs.',
    ],
  },
  FIRE_PROPERTY: {
    policyPrefix: 'FIR',
    hasVehicle: false,
    lossRange: [10000, 350000],
    descriptions: [
      'An electrical fault started a fire in the kitchen. Cabinets, the ceiling and some appliances were burnt.',
      'A fire spread from a neighbouring stall and damaged the front of my shop and part of my stock.',
      'Heavy rain caused a short circuit in the storeroom, which burnt shelving and stored goods.',
    ],
  },
  THEFT_BURGLARY: {
    policyPrefix: 'THF',
    hasVehicle: false,
    lossRange: [1500, 60000],
    descriptions: [
      'Thieves forced the back door overnight and took a television, a laptop and a generator.',
      'My shop was broken into after closing. Phones and a cash box were stolen.',
      'Someone entered through a window while we were away and took jewellery and electronics.',
    ],
  },
  MARINE_GOODS: {
    policyPrefix: 'MAR',
    hasVehicle: false,
    lossRange: [8000, 200000],
    descriptions: [
      'A container of goods arrived with water damage to about a third of the cartons.',
      'Part of a truck load of building materials was damaged when the truck overturned on the highway.',
      'Several boxes were crushed and torn during unloading at the port.',
    ],
  },
  PERSONAL_ACCIDENT: {
    policyPrefix: 'PAC',
    hasVehicle: false,
    lossRange: [1000, 40000],
    descriptions: [
      'I slipped on a wet staircase at work and fractured my wrist. I was treated at the hospital.',
      'I was knocked off my motorbike by a car and injured my knee and shoulder.',
      'I fell from a ladder while repairing a roof and was treated for a back injury.',
    ],
  },
  LIABILITY: {
    policyPrefix: 'LIA',
    hasVehicle: false,
    lossRange: [5000, 150000],
    descriptions: [
      'A customer slipped in my shop after a spill and is asking me to pay their medical bills.',
      'A delivery from my business damaged a client’s gate and they are asking for repairs.',
      'A visitor was hurt by a falling signboard outside my premises and has made a claim against me.',
    ],
  },
};

// ------------------------------------------------------------
// SECTION 2: Places and vehicle plates
// ------------------------------------------------------------
export const LOCATIONS = [
  'Madina, Accra',
  'Kasoa, Central Region',
  'Adum, Kumasi',
  'Market Circle, Takoradi',
  'Community 1, Tema',
  'Spintex Road, Accra',
  'Kejetia, Kumasi',
  'Cape Coast town centre',
  'Tamale Central',
  'Koforidua town centre',
  'East Legon, Accra',
  'Achimota, Accra',
  'Sunyani town centre',
  'Ho town centre',
];
export const PLATE_PREFIXES = ['GR', 'AS', 'WR', 'CR', 'ER', 'NR', 'BA', 'VR'];

// ------------------------------------------------------------
// SECTION 3: Requests, replies, notes and reasons (all invented)
// ------------------------------------------------------------
export const INFO_REQUESTS: { message: string; items: string[] }[] = [
  {
    message: 'Please send a clearer copy of your driving licence. The photo we received is blurry.',
    items: ['Driving licence (copy)'],
  },
  {
    message: 'We need the written repair estimate from a registered garage.',
    items: ['Repair estimate'],
  },
  {
    message: 'Please upload photos that show all sides of the damage.',
    items: ['Photos of the damage'],
  },
  {
    message: 'Please send the police report and a list of the items taken.',
    items: ['Police report', 'List of stolen items with values'],
  },
  {
    message: 'We could not read your Ghana Card copy. Please upload it again.',
    items: ['Ghana Card (copy)'],
  },
];
export const CUSTOMER_RESPONSES = [
  'I have uploaded the document you asked for.',
  'Sorry for the delay. The new copy is attached.',
  'Please find the requested photos attached.',
];
export const NOTE_TEXTS = [
  'Called the customer to confirm the incident details. They match the claim form.',
  'Garage estimate looks reasonable for the damage described.',
  'Policy was active on the date of loss. No exclusions found so far.',
  'Customer is responsive. Asked for the original police extract.',
  'Photos are clear enough, so no loss adjuster visit is needed.',
  'Checked the policy schedule: an excess applies. Noted for the decision.',
];
export const RECOMMEND_APPROVE_REASONS = [
  'Documents are complete and the loss matches the cover on the policy.',
  'The policy was active on the date of loss and the damage fits the photos and estimate.',
];
export const RECOMMEND_DECLINE_REASONS = [
  'The incident date falls outside the period of cover on the policy.',
  'The damage described is not covered under the policy terms.',
  'The documents supplied do not support the loss claimed.',
];
export const CUSTOMER_DECLINE_REASONS = [
  'The loss happened outside the period your policy covered.',
  'The damage described is not covered by the terms of your policy.',
  'The documents we received do not support the loss you described.',
];
export const SUPERVISOR_CONFIRM_REASONS = [
  'I agree with the recommendation after reviewing the file.',
  'Confirmed. The file is complete and the recommendation is supported.',
];
export const SUPERVISOR_OVERRIDE_REASON =
  'I am overriding the recommendation to decline: the extra evidence on file shows the loss is covered.';
export const SENT_BACK_REASONS = [
  'Please clarify the repair estimate before a decision is made.',
  'More detail is needed on the circumstances of the loss.',
];
