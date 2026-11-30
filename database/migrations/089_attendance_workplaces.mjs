// BW05–06: retain actual recorded workplace and all original constraints; no data rewrite or new payroll rule.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE FUNCTION attendance_derive_workplace_type() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 SELECT l.type INTO NEW.branch_type FROM public.locations_location l WHERE l.id=NEW.branch_id;
 IF NEW.branch_type IS NULL THEN RAISE EXCEPTION 'Attendance workplace unavailable' USING ERRCODE='23503'; END IF;
 RETURN NEW;
END $$;
DO $$
DECLARE target text; rel regclass; old_check text; matches integer;
BEGIN
 FOREACH target IN ARRAY ARRAY['attendance_settings','attendance_roster','attendance_file','attendance_mark','attendance_payroll_policy','attendance_payslip'] LOOP
  rel:=format('public.%I',target)::regclass;
  SELECT count(*),min(c.conname::text) INTO matches,old_check FROM pg_constraint c
  WHERE c.conrelid=rel AND c.contype='c'
  AND c.conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=rel AND attname='branch_type' AND NOT attisdropped)]::smallint[];
  IF matches<>1 THEN RAISE EXCEPTION 'Expected one attendance workplace type constraint'; END IF;
  EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I',target,old_check);
  EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK(branch_type IN (''BRANCH'',''WAREHOUSE''))',target,target||'_workplace_type');
  EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.attendance_derive_workplace_type()',target||'_derive_workplace',target);
 END LOOP;
END $$;
`);}
export async function down(){throw new Error('Attendance workplace recovery requires approved restore or forward fix; historical records must be retained.');}
