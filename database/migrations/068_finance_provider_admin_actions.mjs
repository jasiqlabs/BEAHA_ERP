// Standalone draft provider master only; no lender activation or finance sale permission.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('finance.providers.view','View finance providers','finance-do','Finance providers','view',true,'organization',false),
('finance.providers.manage','Configure draft finance providers','finance-do','Finance providers','action',true,'organization',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Finance provider action rollback requires approved recovery.');}
