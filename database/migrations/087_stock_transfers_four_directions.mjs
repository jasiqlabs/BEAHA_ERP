// BW02: widen only the existing type-pair constraint; keep endpoint identity, stock and lifecycle constraints.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
DO $$
DECLARE old_check text; matches integer;
BEGIN
 SELECT count(*),min(c.conname::text) INTO matches,old_check
 FROM pg_constraint c
 WHERE c.conrelid='public.stock_transfers_document'::regclass AND c.contype='c'
 AND c.conkey @> ARRAY[
   (SELECT attnum FROM pg_attribute WHERE attrelid=c.conrelid AND attname='source_type' AND NOT attisdropped),
   (SELECT attnum FROM pg_attribute WHERE attrelid=c.conrelid AND attname='destination_type' AND NOT attisdropped)
 ]::smallint[] AND cardinality(c.conkey)=2;
 IF matches<>1 THEN RAISE EXCEPTION 'Expected one stock transfer direction constraint'; END IF;
 EXECUTE format('ALTER TABLE public.stock_transfers_document DROP CONSTRAINT %I',old_check);
 ALTER TABLE public.stock_transfers_document ADD CONSTRAINT stock_transfers_four_directions
 CHECK ((source_type,destination_type) IN (('WAREHOUSE','BRANCH'),('BRANCH','BRANCH'),('BRANCH','WAREHOUSE'),('WAREHOUSE','WAREHOUSE')));
END $$;
`);}
export async function down(){throw new Error('Stock transfer direction recovery requires approved forward fix or restore; existing warehouse transfers must be retained.');}
