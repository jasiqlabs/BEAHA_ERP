// Immutable protected verification of one exact draft configuration. Not enablement.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE finance_provider_source_verification (
 provider_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 request_key uuid NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 configuration_digest bytea NOT NULL CHECK(octet_length(configuration_digest)=32),
 account_digest bytea NOT NULL CHECK(octet_length(account_digest)=32),
 message_ref text NOT NULL CHECK(message_ref~'^[1-9][0-9]{0,9}$'),
 source_revision text NOT NULL CHECK(source_revision~'^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$' AND split_part(source_revision,':',2)=message_ref),
 document_digest bytea NOT NULL CHECK(octet_length(document_digest)=32),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(provider_id,revision),UNIQUE(actor_id,request_key),
 FOREIGN KEY(provider_id,revision) REFERENCES finance_provider_revision(provider_id,revision) ON DELETE RESTRICT
);
CREATE FUNCTION finance_provider_source_verification_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE current_row finance_provider; current_config finance_provider_revision;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Finance source review history is immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT current_row FROM finance_provider WHERE id=NEW.provider_id FOR UPDATE;
 SELECT * INTO STRICT current_config FROM finance_provider_revision WHERE provider_id=NEW.provider_id AND revision=NEW.revision;
 IF current_row.current_revision<>NEW.revision OR current_config.status NOT IN ('DRAFT','DISABLED') OR current_config.format_labels IS NULL OR current_config.source_setup IS NULL THEN
  RAISE EXCEPTION 'Current configured provider draft is required' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_provider_source_verification_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_provider_source_verification FOR EACH ROW EXECUTE FUNCTION finance_provider_source_verification_guard();
`);}
export async function down(){throw new Error('Finance source review rollback requires approved recovery.');}
