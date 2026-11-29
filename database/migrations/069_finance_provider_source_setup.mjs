// BE14 draft inbound metadata only; no credential, verification or enabled state.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE FUNCTION finance_provider_source_valid(config jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE sender text; localpart text; domainpart text; label text;
BEGIN
 IF config IS NULL THEN RETURN true; END IF;
 IF jsonb_typeof(config)<>'object' OR octet_length(config::text)>2048 THEN RETURN false; END IF;
 IF NOT (config \?& ARRAY['mailboxRef','sender','selection']) OR EXISTS(SELECT FROM jsonb_object_keys(config) AS k(key) WHERE k.key NOT IN ('mailboxRef','sender','selection')) THEN RETURN false; END IF;
 IF jsonb_typeof(config->'mailboxRef') IS DISTINCT FROM 'string' OR jsonb_typeof(config->'sender') IS DISTINCT FROM 'string' OR jsonb_typeof(config->'selection') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
 IF (config->>'mailboxRef') !~ '^[A-Za-z0-9_-]{1,128}$' OR (config->>'selection') NOT IN ('SINGLE_LEAF','PDF_WITH_OPTIONAL_TEXT_BODY') THEN RETURN false; END IF;
 sender=config->>'sender';localpart=split_part(sender,'@',1);domainpart=split_part(sender,'@',2);
 IF length(sender)>254 OR sender<>(localpart||'@'||domainpart) OR length(localpart) NOT BETWEEN 1 AND 64 OR localpart !~ ('^[A-Za-z0-9.!#$%&''*+/=\?^_'||chr(96)||'{}|~-]+$') OR left(localpart,1)='.' OR right(localpart,1)='.' OR position('..' in localpart)>0 OR length(domainpart)>253 OR position('.' in domainpart)=0 THEN RETURN false; END IF;
 FOREACH label IN ARRAY string_to_array(domainpart,'.') LOOP
  IF label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
ALTER TABLE finance_provider_revision ADD COLUMN source_setup jsonb;
ALTER TABLE finance_provider_revision ADD CONSTRAINT finance_provider_source_setup_valid CHECK(finance_provider_source_valid(source_setup) AND (created_by IS NOT NULL OR source_setup IS NULL));
`);}
export async function down(){throw new Error('Finance source configuration rollback requires approved recovery.');}
