/**
 * ============================================================
 * FILE: shared/src/index.ts
 * PURPOSE: The front door of the shared package: re-exports everything it offers.
 * USED BY: anything that writes: import { ROLES } from '@claimtrack/shared'
 * HOW IT WORKS (plain English): lists each shared file so other code needs
 *   only one import path. Zod validation schemas join in Stage 3.
 * RELATED REQUIREMENT: Section 3: one shared schema package for browser and API
 * ============================================================
 */

export * from './roles';
export * from './claimStatus';
export * from './statusTransitions';
export * from './auditActions';
export * from './slaRules';
export * from './errors';
export * from './schemas/auth';
export * from './schemas/profile';
export * from './schemas/users';
export * from './schemas/claimTypeSettings';
export * from './schemas/settings';
export * from './http';
export * from './legal';
export * from './permissions';
export * from './schemas/claims';
export * from './schemas/audit';
export * from './claimTypes';
export * from './claimReference';
export * from './wizard';
export * from './schemas/claimWizard';
export * from './documents';
export * from './schemas/documents';
export * from './schemas/notifications';
export * from './schemas/informationRequests';
export * from './schemas/staff';
export * from './schemas/staffWork';
export * from './schemas/decisions';
export * from './staffActions';
