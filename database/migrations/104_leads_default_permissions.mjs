// BE18: restore approved conservative defaults only for untouched, never-assigned templates.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
-- Same identity policy serialization point as the current authorization/grant owner.
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
WITH defaults(template_key,action_key) AS (VALUES
 ('sales_executive','leads.view'),('sales_executive','leads.create'),
 ('sales_executive','leads.edit'),('sales_executive','leads.followup'),
 ('admin_general_manager','leads.view'),('branch_manager','leads.view'))
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,d.action_key FROM defaults d
 JOIN identity_roles r ON r.template_key=d.template_key
 JOIN identity_actions a ON a.action_key=d.action_key AND a.delivered AND a.scope_kind='location' AND NOT a.sensitive
 WHERE r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1
 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Inquiry default permissions recovery requires approved forward fix or restore.');}
