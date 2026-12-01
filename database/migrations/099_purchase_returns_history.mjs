// BE17 US003 scoped historical read only.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE INDEX purchase_returns_invoice_search ON purchase_returns_document(lower(original_invoice_snapshot->>'invoiceDisplay')) WHERE assembly_state='COMPLETED';
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('purchase_returns.history','View recorded purchase returns','purchase_returns','Purchase returns','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Purchase return history permission recovery requires approved forward fix or restore.');}
