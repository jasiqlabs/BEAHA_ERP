// BE19 US003: scoped complaint dashboard/list filters.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE INDEX complaints_branch_product ON complaints_record(branch_id,lower(product_name) text_pattern_ops,created_at DESC,id);
CREATE INDEX complaints_branch_brand ON complaints_record(branch_id,lower(brand_name) text_pattern_ops,created_at DESC,id);
CREATE INDEX complaints_branch_category ON complaints_record(branch_id,lower(category_name) text_pattern_ops,created_at DESC,id);
CREATE INDEX complaints_branch_imei ON complaints_record(branch_id,imei_display);
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('complaints.dashboard.view','View complaint dashboard','complaints','Complaints','view',true,'location',false);
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
WITH defaults(template_key,action_key) AS (VALUES ('admin_general_manager','complaints.dashboard.view'),('branch_manager','complaints.dashboard.view'))
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,d.action_key FROM defaults d JOIN identity_roles r ON r.template_key=d.template_key
 JOIN identity_actions a ON a.action_key=d.action_key AND a.delivered AND a.scope_kind='location' AND NOT a.sensitive
 WHERE r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Complaint recovery requires an approved forward fix or restore.');}
