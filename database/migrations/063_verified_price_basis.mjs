// BE13 verified policy basis variants; no active policy or statutory default seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE products_tax_policy DROP CONSTRAINT products_tax_policy_activation_gate;
ALTER TABLE products_tax_policy ADD CONSTRAINT products_tax_policy_activation_gate CHECK(
 (NOT active AND rounding_strategy_key IS NULL AND legal_basis_ref IS NULL AND verification_ref IS NULL) OR
 (effective_from IS NOT NULL AND rounding_strategy_key IS NOT NULL AND rounding_strategy_key IN (
 'INCL_REDUCING_UP_CGST_UP','INCL_REDUCING_UP_SGST_UP','INCL_REDUCING_UP_CGST_DOWN','INCL_REDUCING_UP_SGST_DOWN','INCL_NONREDUCING_UP_CGST_UP','INCL_NONREDUCING_UP_SGST_UP','INCL_NONREDUCING_UP_CGST_DOWN','INCL_NONREDUCING_UP_SGST_DOWN','EXCL_REDUCING_UP_CGST_UP','EXCL_REDUCING_UP_SGST_UP','EXCL_REDUCING_UP_CGST_DOWN','EXCL_REDUCING_UP_SGST_DOWN','EXCL_NONREDUCING_UP_CGST_UP','EXCL_NONREDUCING_UP_SGST_UP','EXCL_NONREDUCING_UP_CGST_DOWN','EXCL_NONREDUCING_UP_SGST_DOWN'
 ) AND legal_basis_ref IS NOT NULL AND length(btrim(legal_basis_ref))>0
 AND verification_ref IS NOT NULL AND length(btrim(verification_ref))>0
 AND ((classification='GST' AND basis IS NOT NULL
 AND ((basis='INCLUSIVE' AND left(rounding_strategy_key,5)='INCL_') OR (basis='EXCLUSIVE' AND left(rounding_strategy_key,5)='EXCL_'))
 AND rate_bps IS NOT NULL AND cgst_bps IS NOT NULL AND sgst_bps IS NOT NULL AND igst_bps IS NOT NULL
 AND cgst_bps=sgst_bps AND cgst_bps+sgst_bps=rate_bps AND igst_bps=rate_bps)
 OR (classification='LAWFUL_NON_GST' AND left(rounding_strategy_key,5)='INCL_')))
);
`);}
export async function down(){throw new Error('Verified retail policy rollback requires approved recovery.');}
