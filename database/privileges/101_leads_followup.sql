BEGIN;
GRANT UPDATE(assigned_employee_id,assigned_name_snapshot,followup_at,status,version,updated_at) ON leads_inquiry TO beaha_app;
COMMIT;
