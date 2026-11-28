// BE-05 US-001: expose only implemented master and private image actions.
// No automatic ordinary role grants, price, tax, catalog or stock action exposure.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('products.master.view','View product masters','products','Product masters','view',true,'organization',false),
('products.master.create','Create product masters','products','Product masters','create',true,'organization',false),
('products.master.edit','Edit product masters','products','Product masters','edit',true,'organization',false),
('products.master.status','Activate or deactivate product masters','products','Product masters','action',true,'organization',false),
('products.image.upload','Upload and manage product images','products','Private product images','edit',true,'organization',false),
('products.image.view','View private product images','products','Private product images','view',true,'organization',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Product action rollback requires approved recovery.');}
