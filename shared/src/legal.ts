/**
 * ============================================================
 * FILE: shared/src/legal.ts
 * PURPOSE: The version of the privacy notice that people agree to.
 * USED BY: registration (server) and, later, the privacy notice page (website).
 * HOW IT WORKS (plain English): when someone registers, we save this version string with the
 *   time they accepted. If the notice is ever rewritten, change the version here: the database
 *   then shows exactly who accepted which wording.
 * RELATED REQUIREMENT: Act 843 (Data Protection Act, 2012): recorded consent
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: Versions
// ------------------------------------------------------------
export const PRIVACY_NOTICE_VERSION = '2026-11';
