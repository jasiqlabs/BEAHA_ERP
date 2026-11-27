// BE-02 approved location ownership and permission-scope schema. No business records seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE locations_registration (
 id uuid PRIMARY KEY,
 gstin varchar(15) UNIQUE CHECK(gstin IS NULL OR (gstin ~ '^[0-9]{2}[A-Z0-9]{13}$' AND left(gstin,2)=state_code)),
 legal_name varchar(160) NOT NULL CHECK(char_length(legal_name)>0 AND legal_name=btrim(legal_name)),
 registered_address varchar(500) NOT NULL CHECK(char_length(registered_address)>0 AND registered_address=btrim(registered_address)),
 state_code char(2) NOT NULL CHECK(state_code ~ '^[0-9]{2}$'),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE locations_location (
 id uuid PRIMARY KEY,
 type text NOT NULL CHECK(type IN ('BRANCH','WAREHOUSE')),
 name varchar(120) NOT NULL CHECK(char_length(name)>0 AND name=btrim(name)),
 name_key varchar(120) NOT NULL CHECK(name_key=lower(btrim(name))),
 address varchar(500),
 registration_id uuid REFERENCES locations_registration(id) ON DELETE RESTRICT,
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT locations_location_type_name_key UNIQUE(type,name_key),
 UNIQUE(id,type)
);
CREATE INDEX locations_location_directory ON locations_location(type,active,name_key,id);
CREATE INDEX locations_location_name_order ON locations_location(name_key,id);
CREATE INDEX locations_location_registration ON locations_location(registration_id);
CREATE INDEX locations_registration_directory ON locations_registration(lower(legal_name),id);
CREATE TABLE locations_scope_revision (
 user_id uuid PRIMARY KEY REFERENCES identity_users(id) ON DELETE RESTRICT,
 version bigint NOT NULL CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE locations_user_grant (
 user_id uuid NOT NULL REFERENCES locations_scope_revision(user_id) ON DELETE RESTRICT,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 granted_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 granted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,location_id)
);
CREATE INDEX locations_grant_reverse ON locations_user_grant(location_id,user_id);
CREATE TABLE locations_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL,
 request_key uuid NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 result_kind text NOT NULL CHECK(result_kind IN ('LOCATION','REGISTRATION','GRANTS')),
 result_ref uuid NOT NULL,
 result_version bigint NOT NULL CHECK(result_version>0),
 context_refs uuid[] NOT NULL CHECK(array_position(context_refs,NULL::uuid) IS NULL),
 completed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE locations_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL,
 target_kind text NOT NULL CHECK(target_kind IN ('LOCATION','REGISTRATION','GRANTS')),
 target_ref uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),
 policy_version bigint NOT NULL CHECK(policy_version>0),
 request_key uuid NOT NULL
);
CREATE INDEX locations_audit_target_time ON locations_audit(target_kind,target_ref,occurred_at DESC,id);
CREATE FUNCTION locations_protect_master() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Location master history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.type IS DISTINCT FROM OLD.type OR NEW.version<=OLD.version THEN
   RAISE EXCEPTION 'Location identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER locations_master_protect BEFORE UPDATE OR DELETE ON locations_location FOR EACH ROW EXECUTE FUNCTION locations_protect_master();
CREATE FUNCTION locations_protect_registration() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Registration history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.version<=OLD.version THEN
   RAISE EXCEPTION 'Registration identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER locations_registration_protect BEFORE UPDATE OR DELETE ON locations_registration FOR EACH ROW EXECUTE FUNCTION locations_protect_registration();
CREATE FUNCTION locations_immutable_history() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 RAISE EXCEPTION 'Location operation and audit history are immutable' USING ERRCODE='23514';
END;
$$;
CREATE TRIGGER locations_operation_protect BEFORE UPDATE OR DELETE ON locations_operation FOR EACH ROW EXECUTE FUNCTION locations_immutable_history();
CREATE TRIGGER locations_audit_protect BEFORE UPDATE OR DELETE ON locations_audit FOR EACH ROW EXECUTE FUNCTION locations_immutable_history();
`);}
export async function down(){throw new Error('Location rollback requires approved backup and recovery.');}
