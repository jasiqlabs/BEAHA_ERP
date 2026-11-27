// BE-05 US-002: delivered central pricing/tax configuration actions only; no ordinary auto-grants.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('products.pricing.view','View selling prices','products','Pricing','view',true,'organization',false),
('products.pricing.edit','Edit selling prices and settings','products','Pricing','edit',true,'organization',true),
('products.pricing.minimum_edit','View and edit minimum prices','products','Pricing','edit',true,'organization',true),
('products.cost.view','View purchase cost','products','Purchase cost','view',true,'organization',true),
('products.cost.edit','Edit purchase cost','products','Purchase cost','edit',true,'organization',true),
('products.tax.view','View tax configuration','products','Tax settings','view',true,'organization',false),
('products.tax.manage','Manage tax configuration','products','Tax settings','edit',true,'organization',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Product pricing action rollback requires approved recovery.');}
