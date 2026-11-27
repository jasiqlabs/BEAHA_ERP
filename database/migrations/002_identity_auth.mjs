// BE-01 / US-002: actual OTP, admission and session persistence. No external call or test bypass.
export const config = {transaction:true};
export async function up(knex){
  await knex.raw(String.raw`
CREATE TABLE identity_otp_subject (
 subject_key bytea PRIMARY KEY CHECK(octet_length(subject_key)=32),
 current_challenge_id uuid,
 subject_window_start timestamptz NOT NULL DEFAULT now(),
 send_count integer NOT NULL DEFAULT 0 CHECK(send_count>=0),
 day_window_start timestamptz NOT NULL DEFAULT now(),
 day_send_count integer NOT NULL DEFAULT 0 CHECK(day_send_count>=0),
 verify_window_start timestamptz NOT NULL DEFAULT now(),
 verify_count integer NOT NULL DEFAULT 0 CHECK(verify_count>=0),
 last_requested_at timestamptz
);
CREATE TABLE identity_otp_challenges (
 id uuid PRIMARY KEY,
 subject_key bytea NOT NULL REFERENCES identity_otp_subject(subject_key) ON DELETE RESTRICT,
 user_id uuid REFERENCES identity_users(id) ON DELETE RESTRICT,
 user_security_version bigint CHECK(user_security_version>0),
 purpose text NOT NULL CHECK(purpose='sign_in'),
 provider text NOT NULL CHECK(provider IN ('aisensy','msg91')),
 config_fingerprint text NOT NULL CHECK(config_fingerprint ~ '^[0-9a-f]{64}$'),
 state text NOT NULL CHECK(state IN ('pending_send','accepted','unknown_send','failed','verification_pending','consumed','invalidated')),
 verifier_digest bytea CHECK(octet_length(verifier_digest)=32),
 provider_ref_ciphertext bytea CHECK(octet_length(provider_ref_ciphertext) BETWEEN 29 AND 4096),
 expires_at timestamptz NOT NULL,
 resend_after timestamptz NOT NULL,
 attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count BETWEEN 0 AND 5),
 send_claim_token uuid,
 verify_claim_token uuid,
 verify_claim_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 consumed_at timestamptz,
 UNIQUE(subject_key,id),
 CHECK((user_id IS NULL)=(user_security_version IS NULL)),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '5 minutes'),
 CHECK(resend_after>=created_at AND resend_after<=expires_at),
 CHECK((state='consumed')=(consumed_at IS NOT NULL)),
 CHECK(consumed_at IS NULL OR (consumed_at>=created_at AND consumed_at<=expires_at)),
 CHECK((state='pending_send')=(send_claim_token IS NOT NULL)),
 CHECK((state='verification_pending')=(verify_claim_token IS NOT NULL)),
 CHECK((verify_claim_token IS NULL)=(verify_claim_until IS NULL)),
 CHECK(provider='msg91' OR provider_ref_ciphertext IS NULL),
 CHECK(provider='aisensy' OR verifier_digest IS NULL),
 CHECK(user_id IS NOT NULL OR (verifier_digest IS NULL AND provider_ref_ciphertext IS NULL)),
 CHECK(NOT (provider='aisensy' AND user_id IS NOT NULL AND state IN ('pending_send','accepted','unknown_send')) OR verifier_digest IS NOT NULL),
 CHECK(NOT (provider='msg91' AND user_id IS NOT NULL AND state IN ('accepted','verification_pending')) OR provider_ref_ciphertext IS NOT NULL),
 CHECK(state<>'verification_pending' OR (provider='msg91' AND user_id IS NOT NULL))
);
ALTER TABLE identity_otp_subject ADD CONSTRAINT identity_subject_current_fk FOREIGN KEY(subject_key,current_challenge_id) REFERENCES identity_otp_challenges(subject_key,id) ON DELETE RESTRICT;
CREATE INDEX identity_otp_expiry ON identity_otp_challenges(expires_at,id);
CREATE INDEX identity_otp_user ON identity_otp_challenges(user_id,expires_at) WHERE user_id IS NOT NULL;
CREATE INDEX identity_otp_subject_activity ON identity_otp_subject(last_requested_at);
CREATE TABLE identity_rate_windows (
 scope_kind text NOT NULL CHECK(scope_kind IN ('source','global')),
 scope_key bytea NOT NULL CHECK(octet_length(scope_key)=32),
 window_start timestamptz NOT NULL,
 count integer NOT NULL DEFAULT 0 CHECK(count>=0),
 PRIMARY KEY(scope_kind,scope_key,window_start)
);
CREATE INDEX identity_rate_window_expiry ON identity_rate_windows(window_start);
CREATE TABLE identity_sessions (
 token_digest bytea PRIMARY KEY CHECK(octet_length(token_digest)=32),
 user_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 user_security_version bigint NOT NULL CHECK(user_security_version>0),
 role_id uuid NOT NULL REFERENCES identity_roles(id) ON DELETE RESTRICT,
 role_auth_epoch bigint NOT NULL CHECK(role_auth_epoch>0),
 issued_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 last_seen_at timestamptz NOT NULL,
 revoked_at timestamptz,
 CHECK(expires_at>issued_at AND expires_at<=issued_at+interval '8 hours'),
 CHECK(last_seen_at>=issued_at AND last_seen_at<=expires_at),
 CHECK(revoked_at IS NULL OR revoked_at>=issued_at)
);
CREATE INDEX identity_sessions_user ON identity_sessions(user_id,expires_at);
CREATE INDEX identity_sessions_expiry ON identity_sessions(expires_at);
CREATE INDEX identity_sessions_idle ON identity_sessions(last_seen_at);
`);
}
export async function down(){throw new Error('Identity authentication rollback requires an approved recovery procedure.');}
