// BE09 US001: STN owner document, immutable endpoint/posted history, no stock duplication.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE stock_transfers_document (
 id uuid PRIMARY KEY,
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE CHECK(number>0),
 source_id uuid NOT NULL,source_type text NOT NULL,
 destination_id uuid NOT NULL,destination_type text NOT NULL,
 state text NOT NULL DEFAULT 'DRAFT' CHECK(state IN ('DRAFT','IN_TRANSIT','RECEIVED')),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 dispatch_by uuid REFERENCES identity_users(id) ON DELETE RESTRICT,dispatch_at timestamptz,
 receive_by uuid REFERENCES identity_users(id) ON DELETE RESTRICT,receive_at timestamptz,
 FOREIGN KEY(source_id,source_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 FOREIGN KEY(destination_id,destination_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 CHECK(source_id<>destination_id),
 CHECK((source_type,destination_type) IN (('WAREHOUSE','BRANCH'),('BRANCH','BRANCH'),('BRANCH','WAREHOUSE'))),
 CHECK((state='DRAFT' AND dispatch_by IS NULL AND dispatch_at IS NULL AND receive_by IS NULL AND receive_at IS NULL)
 OR (state='IN_TRANSIT' AND dispatch_by IS NOT NULL AND dispatch_at IS NOT NULL AND receive_by IS NULL AND receive_at IS NULL)
 OR (state='RECEIVED' AND dispatch_by IS NOT NULL AND dispatch_at IS NOT NULL AND receive_by IS NOT NULL AND receive_at IS NOT NULL)),
 CHECK(updated_at>=created_at AND (dispatch_at IS NULL OR dispatch_at>=created_at) AND (receive_at IS NULL OR receive_at>=dispatch_at))
);
CREATE INDEX stock_transfers_source_state_time ON stock_transfers_document(source_id,state,created_at DESC,id);
CREATE INDEX stock_transfers_destination_state_time ON stock_transfers_document(destination_id,state,created_at DESC,id);
CREATE TABLE stock_transfers_line (
 id uuid PRIMARY KEY,stn_id uuid NOT NULL REFERENCES stock_transfers_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 100),
 sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,
 unit_id uuid NOT NULL REFERENCES products_unit(id) ON DELETE RESTRICT,
 entered_qty numeric(18,6) NOT NULL CHECK(entered_qty>0),
 base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 numerator bigint NOT NULL CHECK(numerator>0),denominator bigint NOT NULL CHECK(denominator>0),
 CHECK(entered_qty*numerator=base_qty*denominator),
 UNIQUE(stn_id,ordinal),UNIQUE(stn_id,id)
);
CREATE TABLE stock_transfers_unit (
 stn_id uuid NOT NULL,line_id uuid NOT NULL,unit_id uuid NOT NULL REFERENCES inventory_unit(id) ON DELETE RESTRICT,
 PRIMARY KEY(stn_id,unit_id),
 FOREIGN KEY(stn_id,line_id) REFERENCES stock_transfers_line(stn_id,id) ON DELETE RESTRICT
);
CREATE INDEX stock_transfers_unit_line ON stock_transfers_unit(stn_id,line_id);
CREATE TABLE stock_transfers_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('stock_transfers.create','stock_transfers.edit','stock_transfers.dispatch','stock_transfers.receive')),
 request_key uuid NOT NULL,authorized_leg_location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 digest bytea NOT NULL CHECK(octet_length(digest)=32),
 result_ref uuid NOT NULL REFERENCES stock_transfers_document(id) ON DELETE RESTRICT,
 result_version bigint NOT NULL CHECK(result_version>0),
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE stock_transfers_history (
 id uuid PRIMARY KEY,stn_id uuid NOT NULL REFERENCES stock_transfers_document(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('CREATE','EDIT','DISPATCH','RECEIVE')),
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 authorized_leg_location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 at timestamptz NOT NULL DEFAULT clock_timestamp(),
 version bigint NOT NULL CHECK(version>0),request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),
 UNIQUE(stn_id,version)
);
CREATE FUNCTION stock_transfers_protect_document() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Transfer records must be retained' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.number,NEW.source_id,NEW.source_type,NEW.destination_id,NEW.destination_type,NEW.created_by,NEW.created_at)
 IS DISTINCT FROM (OLD.id,OLD.number,OLD.source_id,OLD.source_type,OLD.destination_id,OLD.destination_type,OLD.created_by,OLD.created_at)
 OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at
 OR NOT ((OLD.state='DRAFT' AND NEW.state IN ('DRAFT','IN_TRANSIT')) OR (OLD.state='IN_TRANSIT' AND NEW.state='RECEIVED'))
 OR (OLD.state='IN_TRANSIT' AND (NEW.dispatch_by,NEW.dispatch_at) IS DISTINCT FROM (OLD.dispatch_by,OLD.dispatch_at))
 THEN RAISE EXCEPTION 'Transfer identity, history or transition is protected' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER stock_transfers_document_protect BEFORE UPDATE OR DELETE ON stock_transfers_document FOR EACH ROW EXECUTE FUNCTION stock_transfers_protect_document();
CREATE FUNCTION stock_transfers_draft_only() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE ref uuid;
BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Replace draft lines rather than modifying posted facts' USING ERRCODE='23514'; END IF;
 ref:=CASE WHEN TG_OP='DELETE' THEN OLD.stn_id ELSE NEW.stn_id END;
 IF NOT EXISTS(SELECT 1 FROM stock_transfers_document WHERE id=ref AND state='DRAFT' FOR SHARE) THEN RAISE EXCEPTION 'Only draft transfer lines may be changed' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER stock_transfers_line_draft BEFORE INSERT OR UPDATE OR DELETE ON stock_transfers_line FOR EACH ROW EXECUTE FUNCTION stock_transfers_draft_only();
CREATE TRIGGER stock_transfers_unit_draft BEFORE INSERT OR UPDATE OR DELETE ON stock_transfers_unit FOR EACH ROW EXECUTE FUNCTION stock_transfers_draft_only();
CREATE FUNCTION stock_transfers_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Transfer history and receipts are immutable' USING ERRCODE='23514'; END; $$;
CREATE TRIGGER stock_transfers_operation_immutable BEFORE UPDATE OR DELETE ON stock_transfers_operation FOR EACH ROW EXECUTE FUNCTION stock_transfers_immutable();
CREATE TRIGGER stock_transfers_history_immutable BEFORE UPDATE OR DELETE ON stock_transfers_history FOR EACH ROW EXECUTE FUNCTION stock_transfers_immutable();
`);}
export async function down(){throw new Error('Stock transfer rollback requires approved backup and recovery.');}
