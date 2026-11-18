-- ============================================================
-- FILE: prisma/migrations/20261118220000_audit_log_append_only/migration.sql
-- PURPOSE: Makes the "AuditLog" table append-only at database level.
-- HOW IT WORKS (plain English): 1) a function that always refuses with a clear
--   message 2) a trigger that runs it before any UPDATE or DELETE of a row
--   3) a second trigger that runs it before any TRUNCATE (wipe the whole table).
--   INSERT is untouched, so the app can still add new entries.
-- RELATED REQUIREMENT: Section 5.4: append-only; no UI or API can edit or delete audit rows
-- ============================================================

-- SECTION 1: The refusing function
CREATE OR REPLACE FUNCTION audit_log_block_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$ LANGUAGE plpgsql;

-- SECTION 2: Block changing or deleting individual rows
CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION audit_log_block_changes();

-- SECTION 3: Block emptying the whole table
CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_block_changes();