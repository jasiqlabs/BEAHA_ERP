// BE15 US003: separate scoped historical discovery; no default grant or data mutation.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('estimates.history','View estimate history','estimates','Estimates','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Estimate history permission recovery requires approved forward fix or restore.');}
