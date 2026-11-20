/**
 * ============================================================
 * FILE: shared/src/claimTypes.ts
 * PURPOSE: The fixed codes of the claim types, and the rules that depend on the type.
 * USED BY: the claim wizard rules, the server and the website.
 * HOW IT WORKS (plain English): 1) every claim type has a short code that never changes
 *   2) the names and descriptions shown to people live in the database, where an administrator
 *   could edit them 3) a rule such as "motor claims need a vehicle registration" lives here.
 * RELATED REQUIREMENT: Section 5.3 (claim types and their required details)
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The codes
// ------------------------------------------------------------
export const CLAIM_TYPE_CODES = [
  'MOTOR_OWN_DAMAGE',
  'MOTOR_THIRD_PARTY',
  'FIRE_PROPERTY',
  'THEFT_BURGLARY',
  'MARINE_GOODS',
  'PERSONAL_ACCIDENT',
  'LIABILITY',
] as const;

export type ClaimTypeCode = (typeof CLAIM_TYPE_CODES)[number];

// ------------------------------------------------------------
// SECTION 2: Rules that depend on the type
// ------------------------------------------------------------
const VEHICLE_TYPES: readonly ClaimTypeCode[] = ['MOTOR_OWN_DAMAGE', 'MOTOR_THIRD_PARTY'];

/** True if claims of this type must name a vehicle. */
export function requiresVehicle(code: ClaimTypeCode): boolean {
  return VEHICLE_TYPES.includes(code);
}
// ------------------------------------------------------------
// SECTION 3: Checking a code that came from outside
// ------------------------------------------------------------
/** True if the text is one of the known claim type codes. */
export function isClaimTypeCode(value: string): value is ClaimTypeCode {
  return (CLAIM_TYPE_CODES as readonly string[]).includes(value);
}
