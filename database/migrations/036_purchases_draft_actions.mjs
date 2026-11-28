// BE08 US001: delivered draft and supplier actions only. No posting.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('suppliers.lookup','Look up active suppliers','purchases','Suppliers','action',true,'location',false),
('suppliers.view','View supplier details','purchases','Suppliers','view',true,'location',false),
('suppliers.create','Create supplier','purchases','Suppliers','create',true,'location',false),
('suppliers.edit','Edit supplier details','purchases','Suppliers','edit',true,'location',false),
('suppliers.status','Change supplier status','purchases','Suppliers','action',true,'location',false),
('purchases.view','View purchase drafts','purchases','Purchase drafts','view',true,'location',false),
('purchases.create','Create purchase drafts','purchases','Purchase drafts','create',true,'location',false),
('purchases.edit','Edit purchase drafts','purchases','Purchase drafts','edit',true,'location',false),
('purchases.cost_view','View purchase costs and payments','purchases','Purchase amounts','view',true,'location',true),
('purchases.cost_enter','Enter purchase costs','purchases','Purchase amounts','edit',true,'location',true),
('purchases.payment_record','Enter proposed purchase payments','purchases','Purchase amounts','action',true,'location',true);
-- Initial defaults only for active unassigned unchanged templates. No implicit payment/status/complete grant.
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,a.action_key FROM identity_roles r CROSS JOIN identity_actions a
 WHERE r.version=1 AND r.active AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 AND ((r.template_key='purchase_operator' AND a.action_key IN ('suppliers.lookup','suppliers.view','suppliers.create','suppliers.edit','purchases.view','purchases.create','purchases.edit','purchases.cost_view','purchases.cost_enter'))
 OR (r.template_key='accountant' AND a.action_key IN ('purchases.view','purchases.cost_view'))
 OR (r.template_key IN ('admin_general_manager','branch_manager') AND a.action_key='purchases.view'))
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Purchase action rollback requires approved recovery.');}
