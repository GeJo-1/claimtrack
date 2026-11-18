/**
 * ============================================================
 * FILE: shared/src/slaRules.ts
 * PURPOSE: The default NIC deadline rules, in ONE place, ready to adjust after insurer interviews.
 * USED BY: the seed (stores them as a setting), the SLA clock (Stage 6) and the Admin settings page.
 * HOW IT WORKS (plain English): 1) lists how many days the insurer has at each
 *   stage 2) says when the clock turns amber and red 3) says which weekdays
 *   count as working days. Public holidays live in the database and also
 *   do not count. The Admin can override these values in the settings page.
 * RELATED REQUIREMENT: Section 5.6 (1): NIC SLA clock, configurable in one settings file
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The rule shape
// ------------------------------------------------------------
export type SlaRules = {
  /** Days allowed to get the discharge voucher signed after liability is admitted. */
  dischargeVoucherDays: number;
  /** Whether those days are counted as working days or calendar days. */
  dischargeVoucherDayType: 'working' | 'calendar';
  /** Working days allowed to pay after the voucher is signed. */
  paymentWorkingDays: number;
  /** The clock turns amber when this many days or fewer remain. */
  amberWhenDaysLeft: number;
  /** The clock turns red when this many days or fewer remain. */
  redWhenDaysLeft: number;
  /** Weekdays that count as working days (1 = Monday ... 7 = Sunday). */
  workingWeekdays: number[];
};

// ------------------------------------------------------------
// SECTION 2: The defaults
// What it does: our reading of the NIC expectations in the brief.
// Why: "3 days" is treated as working days until the insurer confirms otherwise.
// ------------------------------------------------------------
export const DEFAULT_SLA_RULES: SlaRules = {
  dischargeVoucherDays: 3,
  dischargeVoucherDayType: 'working',
  paymentWorkingDays: 5,
  amberWhenDaysLeft: 2,
  redWhenDaysLeft: 1,
  workingWeekdays: [1, 2, 3, 4, 5],
};
