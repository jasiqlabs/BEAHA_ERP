import type {Knex} from 'knex';
import {C} from './product-catalog-policy.ts';
const migration='025_products_catalog_actions.mjs';
/** The catalog uses the already validated master and pricing schema; both must precede this check. */
export async function productCatalogReady(db:Knex):Promise<boolean>{
 const installed=await db('knex_migrations').where({name:migration}).first('name');
 if(installed?.name!==migration)return false;
 const delivered=await db('identity_actions').where({delivered:true,scope_kind:'location',module_key:'products'}).whereIn('action_key',[C.view,C.lookup]).pluck('action_key');
 return delivered.length===2&&delivered.includes(C.view)&&delivered.includes(C.lookup);
}
