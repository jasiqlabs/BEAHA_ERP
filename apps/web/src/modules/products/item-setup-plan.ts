import type {ProductRatePatch,ProductSkuDraft,ProductSkuView} from '@beaha/contracts';
import {FormInputFault} from '../../shared/api.ts';
import {R,rupeeMinor} from './pricing-api.ts';
import {P,validProductImage} from './product-api.ts';

export type TaxChoice={id:string;name:string};
export type SetupDraft={purchase:string;sale:string;minimum:string;mrp:string;discount:''|'true'|'false';tax:TaxChoice|null;files:File[]};
export type InitialRate=Omit<ProductRatePatch,'expectedVersion'|'requestKey'>;
export type ImageStage={stageId:string;expiresAt:string};
export type SetupPlan={sku:ProductSkuDraft;rate:InitialRate;files:File[];stages?:ImageStage[]};
export function confirmedImageStages(files:readonly File[],uploaded:ReadonlyMap<File,ImageStage>,now=Date.now()):ImageStage[]{
 const seen=new Set<string>();
 return files.map(file=>{const stage=uploaded.get(file);if(!stage||!Number.isFinite(Date.parse(stage.expiresAt))||Date.parse(stage.expiresAt)<=now)throw new FormInputFault('Upload or refresh all selected images before saving the item.');if(seen.has(stage.stageId))throw new FormInputFault('Remove the repeated image selection before saving.');seen.add(stage.stageId);return stage;});
}
export type InitialSetup={actor:string;policyVersion:string;plans:SetupPlan[]};
export const blankSetup=():SetupDraft=>({purchase:'',sale:'',minimum:'',mrp:'',discount:'',tax:null,files:[]});
export function setupGrants(actions:readonly string[]){
 const has=(a:string)=>actions.includes(a),view=has(P.view),sale=view&&has(R.view)&&has(R.edit),minimum=view&&has(R.view)&&has(R.minimum);
 return {sale,pair:sale&&minimum,cost:view&&has(R.costView)&&has(R.costEdit),tax:sale&&has(R.taxView),images:view&&has(P.edit)&&has(P.imageUpload)};
}
export function initialRateAction(patch:InitialRate){
 return Object.keys(patch).some(k=>k!=='minimumMinor'&&k!=='purchaseMinor')?R.edit:Object.hasOwn(patch,'minimumMinor')?R.minimum:R.costEdit;
}
export function prepareInitialSetup(sku:ProductSkuDraft,draft:SetupDraft,actions:readonly string[]):SetupPlan{
 const g=setupGrants(actions),rate:InitialRate={};
 if((draft.sale.trim()||draft.minimum.trim())&&!g.pair||draft.purchase.trim()&&!g.cost||(draft.mrp.trim()||draft.discount)&&!g.sale||draft.tax&&!g.tax||draft.files.length&&!g.images)throw new FormInputFault('Your access changed. Review the item setup before saving.');
 if(draft.sale.trim()||draft.minimum.trim()){
  const sale=rupeeMinor(draft.sale,'selling price'),min=rupeeMinor(draft.minimum,'minimum price');
  if(sale===null||min===null)throw new FormInputFault('Configure selling and minimum prices together, or leave both blank.');
  if(sale==='0')throw new FormInputFault('A zero selling price requires an approved business rule.');
  if(BigInt(min)>BigInt(sale))throw new FormInputFault('Minimum price cannot exceed selling price.');
  rate.saleMinor=sale;rate.minimumMinor=min;
 }
 if(draft.purchase.trim())rate.purchaseMinor=rupeeMinor(draft.purchase,'purchase cost');
 if(draft.mrp.trim())rate.mrpMinor=rupeeMinor(draft.mrp,'MRP');
 if(draft.discount){if(draft.discount!=='true'&&draft.discount!=='false')throw new FormInputFault('Choose valid discount applicability.');rate.discountApplicable=draft.discount==='true';}
 if(draft.tax)rate.taxClassId=draft.tax.id;
 if(draft.files.length>6||draft.files.some(f=>!validProductImage(f)))throw new FormInputFault('Select up to six JPEG or PNG images, 5 MB each.');
 return {sku,rate,files:[...draft.files]};
}

// Early draft feedback only; the server remains authoritative for all identity checks.
export function initialSkuConflict(skus:readonly ProductSkuDraft[]):{index:number;message:string}|null{
 const codes=new Set<string>(),barcodes=new Set<string>(),attributes=new Set<string>();
 for(const [index,sku] of skus.entries()){
  const code=sku.itemCode.trim().toLowerCase(),barcode=sku.barcode?.trim()||null;
  const key=JSON.stringify(Object.entries(sku.attributes).map(([k,v])=>[k.trim(),v.trim()] as const).sort(([a],[b])=>a<b?-1:a>b?1:0));
  if(attributes.has(key))return {index,message:'This variant combination is already included. Enter distinct variant attributes.'};
  if(codes.has(code))return {index,message:'This item code is already included. Enter a unique item code.'};
  if(barcode!==null&&barcodes.has(barcode))return {index,message:'This barcode is already included. Enter a unique barcode.'};
  attributes.add(key);codes.add(code);if(barcode!==null)barcodes.add(barcode);
 }
 return null;
}

export const hasSetup=(p:SetupPlan)=>Object.keys(p.rate).length>0||p.files.length>0;
function sameAttributes(a:Record<string,string>,b:Record<string,string>){const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&a[k]===b[k]);}
/** A receipt identifies the family, not the order of its sellable items. Never bind by index or display label. */
export function resolveInitialTargets(plans:readonly SetupPlan[],rows:readonly ProductSkuView[]){
 const seen=new Set<string>();
 return plans.filter(hasSetup).map(plan=>{
  const matches=rows.filter(row=>row.itemCode===plan.sku.itemCode&&row.barcode===(plan.sku.barcode??null)&&row.active===plan.sku.active&&sameAttributes(row.attributes,plan.sku.attributes));
  if(matches.length!==1||matches[0]!.version!=='1'||seen.has(matches[0]!.id))throw new FormInputFault('The saved item details changed. Open the saved item and review its setup.');
  seen.add(matches[0]!.id);return {plan,sku:matches[0]!};
 });
}
