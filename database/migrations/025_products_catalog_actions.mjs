// BE-05 US-003: location-scoped catalog read and minimal lookup, with no automatic ordinary role grants.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('products.catalog.view','View branch catalog','products','Catalog','view',true,'location',false),
('products.catalog.lookup','Look up products for operations','products','Catalog','action',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Product catalog action rollback requires approved recovery.');}
