// BE-01: owner-approved 12-hour session ceiling. Preserve historical migration and all rows.
export const config={transaction:true};
export async function up(knex){
  await knex.raw(String.raw`
DO $$
DECLARE old_name name; matches integer;
BEGIN
 SELECT count(*), min(conname::text)::name INTO matches, old_name
 FROM pg_constraint
 WHERE conrelid='public.identity_sessions'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%expires_at > issued_at%'
 AND pg_get_constraintdef(oid) LIKE '%expires_at <= (issued_at +%'
 AND (pg_get_constraintdef(oid) LIKE '%08:00:00%' OR pg_get_constraintdef(oid) LIKE '%8 hours%');
 IF matches<>1 THEN RAISE EXCEPTION 'Expected original identity session duration constraint'; END IF;
 EXECUTE format('ALTER TABLE public.identity_sessions DROP CONSTRAINT %I',old_name);
END $$;
ALTER TABLE public.identity_sessions ADD CONSTRAINT identity_sessions_max_duration
 CHECK(expires_at>issued_at AND expires_at<=issued_at+interval '12 hours');
`);
}
export async function down(){throw new Error('Session duration rollback requires an approved forward repair or restore.');}
