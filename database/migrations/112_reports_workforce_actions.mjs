// BE21 BW07: additive explicit read-only permissions; no ordinary default grants.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('reports.workforce.view','View current workforce','reporting','Workforce','view',true,'location',false),
 ('reports.issued_payroll.view','View issued payroll summary','reporting','Issued payroll','view',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Workforce report permission recovery requires approved forward fix or restore.');}
