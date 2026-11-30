BEGIN;
GRANT UPDATE(customer_id,customer_name,mobile_e164,alternate_mobile_e164,inquiry_date,interest_sku_id,interest_text,interest_label_snapshot,expected_timeline,notes) ON leads_inquiry TO beaha_app;
GRANT INSERT(customer_lookup_required) ON leads_operation TO beaha_app;
COMMIT;
