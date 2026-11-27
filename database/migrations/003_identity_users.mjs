// BE-01 US-004: operation receipts and delivered account actions.
export const config={transaction:true};
export async function up(knex){
  await knex.raw(String.raw`
CREATE TABLE identity_operations (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL REFERENCES identity_actions(action_key) ON DELETE RESTRICT,
 request_key uuid NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 result_ref uuid NOT NULL,
 result_version bigint NOT NULL CHECK(result_version>0),
 result_kind text NOT NULL CHECK(result_kind IN ('user','role')),
 completed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE INDEX identity_operations_completed ON identity_operations(completed_at);
CREATE INDEX identity_users_display_name ON identity_users(display_name,id);
CREATE INDEX identity_users_mobile_prefix ON identity_users(mobile_e164 text_pattern_ops,id);
CREATE TRIGGER identity_operation_immutable BEFORE UPDATE OR DELETE ON identity_operations
 FOR EACH ROW EXECUTE FUNCTION identity_audit_immutable();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('identity.users.view','View users','identity','Users','view',true,'organization',false),
 ('identity.users.create','Create users','identity','Users','create',true,'organization',true),
 ('identity.users.edit','Edit users','identity','Users','edit',true,'organization',true),
 ('identity.users.assign_role','Assign user roles','identity','Users','action',true,'organization',true),
 ('identity.users.history','View user history','identity','Users','action',true,'organization',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);
}
export async function down(){throw new Error('Identity operations rollback requires approved recovery.');}
