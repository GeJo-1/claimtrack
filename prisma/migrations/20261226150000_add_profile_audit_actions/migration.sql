-- Adds the three audit actions used by the profile page:
--   PROFILE_UPDATED        a person changed their own name or phone number
--   PASSWORD_CHANGED       a person changed their own password
--   PASSWORD_CHANGE_FAILED someone gave the wrong CURRENT password while trying to change it
-- New values go at the END of the list, in the same order as shared/src/auditActions.ts
-- (the enum-sync test compares the two).
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PROFILE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PASSWORD_CHANGED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PASSWORD_CHANGE_FAILED';
