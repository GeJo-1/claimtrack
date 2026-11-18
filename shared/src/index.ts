/**
 * ============================================================
 * FILE: shared/src/index.ts
 * PURPOSE: The front door of the shared package: re-exports everything it offers.
 * USED BY: anything that writes: import { ROLES } from '@claimtrack/shared'
 * HOW IT WORKS (plain English): lists each shared file so other code needs
 *   only one import path. Zod schemas and status rules join in Stage 2/3.
 * RELATED REQUIREMENT: Section 3: one shared schema package for browser and API
 * ============================================================
 */

export * from './roles';
