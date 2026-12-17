export const config = { transaction: true };
export async function up(knex) {
  await knex.raw(`
ALTER TABLE delivery_booking DROP CONSTRAINT IF EXISTS delivery_booking_mobile_e164_check;
ALTER TABLE delivery_booking ADD CONSTRAINT delivery_booking_mobile_e164_check CHECK (mobile_e164 ~ '^[+]91[6-9][0-9]{9}$');
`);
}
export async function down() {
  throw new Error('Delivery mobile check fix rollback requires approved recovery.');
}
