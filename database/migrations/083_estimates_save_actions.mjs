// BE15 US001 only: estimate view/create/edit/print; no conversion or history permission yet.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('estimates.view','View estimates','estimates','Estimates','view',true,'location',false),
('estimates.create','Create estimate','estimates','Estimates','action',true,'location',false),
('estimates.edit','Edit open estimate','estimates','Estimates','action',true,'location',false),
('estimates.print','Download saved estimate','estimates','Estimates','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Estimate permission rollback requires approved recovery.');}
