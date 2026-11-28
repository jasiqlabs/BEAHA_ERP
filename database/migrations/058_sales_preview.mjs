// BE13 preview permissions only. Completion, statutory setup and history are not delivered here.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('sales.pos.view','View point of sale','sales','Point of sale','view',true,'location',false),
('sales.pos.quote','Review sales cart','sales','Point of sale','action',true,'location',false),
('sales.pos.price_override','Override selling price within rules','sales','Point of sale','action',true,'location',true),
('sales.pos.discount_apply','Apply eligible discounts','sales','Point of sale','action',true,'location',false),
('sales.pos.payment_record','Review proposed payments','sales','Point of sale','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Sales preview rollback requires approved recovery.');}
