// BE-03 US003: register delivered employee lifecycle/history/lookup; no silent grant to ordinary roles.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('employees.change_status','Change employee profile status','employees','Employees','status',true,'location',false),
('employees.history','View employee history','employees','Employees','history',true,'location',false),
('employees.lookup','Look up eligible employees','employees','Employees','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Employee lifecycle rollback requires approved recovery.');}
