// BW04: preserve profile identity and historical references; derive actual workplace type from the location owner.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
DO $$
DECLARE old_check text; matches integer;
BEGIN
 SELECT count(*),min(c.conname::text) INTO matches,old_check FROM pg_constraint c
 WHERE c.conrelid='public.employees_profile'::regclass AND c.contype='c'
 AND c.conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=c.conrelid AND attname='branch_type' AND NOT attisdropped)]::smallint[];
 IF matches<>1 THEN RAISE EXCEPTION 'Expected one employee workplace type constraint'; END IF;
 EXECUTE format('ALTER TABLE public.employees_profile DROP CONSTRAINT %I',old_check);
 ALTER TABLE public.employees_profile ADD CONSTRAINT employees_workplace_type CHECK(branch_type IN ('BRANCH','WAREHOUSE'));
END $$;
CREATE FUNCTION employees_derive_workplace_type() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 SELECT l.type INTO NEW.branch_type FROM public.locations_location l WHERE l.id=NEW.branch_id;
 IF NEW.branch_type IS NULL THEN RAISE EXCEPTION 'Employee workplace unavailable' USING ERRCODE='23503'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER employees_profile_derive_workplace BEFORE INSERT OR UPDATE OF branch_id ON public.employees_profile FOR EACH ROW EXECUTE FUNCTION employees_derive_workplace_type();
CREATE OR REPLACE FUNCTION employees_protect_profile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Employee profile history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id
 OR (NEW.branch_id IS NOT DISTINCT FROM OLD.branch_id AND NEW.branch_type IS DISTINCT FROM OLD.branch_type)
 OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.version<=OLD.version THEN
 RAISE EXCEPTION 'Employee profile identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
`);}
export async function down(){throw new Error('Employee workplace recovery requires approved restore or forward fix; historical records must be retained.');}
