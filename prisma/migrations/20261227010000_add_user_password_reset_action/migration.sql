-- Adds the audit action recorded when an administrator resets someone's password.
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'USER_PASSWORD_RESET';
