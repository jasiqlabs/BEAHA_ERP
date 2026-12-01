/** BE17 source entitlement, separate from current stock and financial policy. */
export class PurchaseReturnEligibilityError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='PurchaseReturnEligibilityError';this.field=field;}
}
const fail=(field:string,message:string):never=>{throw new PurchaseReturnEligibilityError(field,message);};
const scale=1000000n;
const ref=(v:unknown):string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)?v.toLowerCase():fail('lines','Choose an original purchase item.');
function qty(v:unknown,positive=true):bigint{
 if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return fail('quantity','Enter a valid quantity with up to six decimal places.');
 const [w,f='']=v.split('.'),n=BigInt(w)*scale+BigInt(f.padEnd(6,'0'));
 if(positive&&n===0n)return fail('quantity','Enter a positive quantity.');return n;
}
function text(n:bigint){const f=(n%scale).toString().padStart(6,'0').replace(/0+$/,'');return String(n/scale)+(f?'.'+f:'');}
const min=(a:bigint,b:bigint)=>a<b?a:b;
export type OriginalPurchaseLine={sourceLineId:string;skuId:string;kind:'GOODS'|'SERVICE';serialized:boolean;baseQty:string;unitRefs:readonly string[]};
export type PriorPurchaseReturn={sourceLineId:string;baseQty:string;unitRef:string|null};
export type CurrentPurchaseStock={sourceLineId:string;availableQty?:string;eligibleUnits:readonly {unitRef:string}[]};
export type EligiblePurchaseLine={sourceLineId:string;skuId:string;kind:'GOODS'|'SERVICE';serialized:boolean;remainingBaseQty:string;currentAvailableBaseQty?:string;eligibleBaseQty:string;eligibleUnitRefs:string[]};
/** Inputs must be actual owner projections and immutable BE17 posted history, never request facts. */
export function buildPurchaseReturnEligibility(original:readonly OriginalPurchaseLine[],prior:readonly PriorPurchaseReturn[],stock:readonly CurrentPurchaseStock[]):EligiblePurchaseLine[]{
 if(!original.length||original.length>100||prior.length>600||stock.length!==original.length)return fail('lines','The original purchase and return history could not be confirmed.');
 const sources=new Map<string,{line:OriginalPurchaseLine;skuId:string;total:bigint;returned:bigint;units:Set<string>;returnedUnits:Set<string>}>(),allUnits=new Set<string>(),skuKinds=new Map<string,string>();
 for(const line of original){
  const key=ref(line.sourceLineId),skuId=ref(line.skuId),total=qty(line.baseQty);
  if(sources.has(key)||!['GOODS','SERVICE'].includes(line.kind)||typeof line.serialized!=='boolean'||line.kind==='SERVICE'&&line.serialized||!Array.isArray(line.unitRefs))return fail('lines','The original purchase items could not be confirmed.');
  const kind=line.kind+':'+line.serialized,previousKind=skuKinds.get(skuId);if(previousKind&&previousKind!==kind)return fail('lines','The original stock tracking details could not be confirmed.');skuKinds.set(skuId,kind);
  const units=new Set<string>();for(const raw of line.unitRefs){const u=ref(raw);if(allUnits.has(u)||allUnits.size>=500)return fail('lines','Original physical item details are inconsistent.');allUnits.add(u);units.add(u);}
  if(line.serialized?total!==BigInt(units.size)*scale:units.size!==0)return fail('lines','Original physical item quantities are inconsistent.');
  sources.set(key,{line,skuId,total,returned:0n,units,returnedUnits:new Set()});
 }
 for(const row of prior){const x=sources.get(ref(row.sourceLineId)),n=qty(row.baseQty);if(!x)return fail('lines','Previous purchase return history is inconsistent.');
  if(x.line.serialized){const unit=ref(row.unitRef);if(n!==scale||!x.units.has(unit)||x.returnedUnits.has(unit))return fail('lines','Previous physical return history is inconsistent.');x.returnedUnits.add(unit);}else if(row.unitRef!==null)return fail('lines','Previous purchase return history is inconsistent.');
  x.returned+=n;if(x.returned>x.total)return fail('quantity','Previous returns exceed the original purchase quantity.');
 }
 const current=new Map<string,CurrentPurchaseStock>(),balances=new Map<string,bigint>();
 for(const row of stock){const key=ref(row.sourceLineId);if(!sources.has(key)||current.has(key))return fail('lines','Current stock details could not be confirmed.');current.set(key,row);}
 return [...sources].map(([sourceLineId,x])=>{
  const row=current.get(sourceLineId);if(!row||!Array.isArray(row.eligibleUnits)||row.eligibleUnits.length>500)return fail('lines','Current stock details could not be confirmed.');
  const remaining=x.total-x.returned,eligibleUnitRefs:string[]=[],seen=new Set<string>();
  for(const entry of row.eligibleUnits){const unit=ref(entry.unitRef);if(!x.units.has(unit)||seen.has(unit))return fail('lines','Current physical item details are inconsistent.');seen.add(unit);if(!x.returnedUnits.has(unit))eligibleUnitRefs.push(unit);}
  let available:bigint|undefined,eligible=remaining;
  if(x.line.kind==='SERVICE'){if(row.availableQty!==undefined||seen.size)return fail('lines','Services cannot have physical stock.');}
  else {
   available=qty(row.availableQty,false);
   if(x.line.serialized){if(available!==BigInt(seen.size)*scale)return fail('lines','Current physical item quantities are inconsistent.');available=BigInt(eligibleUnitRefs.length)*scale;}
   else {const previous=balances.get(x.skuId);if(seen.size||previous!==undefined&&previous!==available)return fail('lines','Current stock changed. Refresh the original purchase and try again.');balances.set(x.skuId,available);}
   eligible=min(remaining,available);
  }
  return {sourceLineId,skuId:x.skuId,kind:x.line.kind,serialized:x.line.serialized,remainingBaseQty:text(remaining),...(available!==undefined?{currentAvailableBaseQty:text(available)}:{}),eligibleBaseQty:text(eligible),eligibleUnitRefs:eligibleUnitRefs.sort()};
 });
}
/** One complete selection, exact decimal quantities and shared nonserialized SKU balance. */
export function validatePurchaseReturnSelection(eligible:readonly EligiblePurchaseLine[],raw:unknown){
 if(!Array.isArray(raw)||!raw.length||raw.length>100)return fail('lines','Select between 1 and 100 original purchase items.');
 const sources=new Map(eligible.map(x=>[x.sourceLineId,x])),usedLines=new Set<string>(),usedUnits=new Set<string>(),demand=new Map<string,bigint>();
 return raw.map((value:unknown)=>{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['sourceLineId','baseQty','unitRefs'].includes(k)))return fail('lines','Review the selected purchase return items.');
  const v=value as Record<string,unknown>,sourceLineId=ref(v.sourceLineId),x=sources.get(sourceLineId),n=qty(v.baseQty);
  if(!x||usedLines.has(sourceLineId))return fail('lines','Select each eligible original purchase item only once.');usedLines.add(sourceLineId);
  if(n>qty(x.eligibleBaseQty,false))return fail('quantity','The return exceeds the remaining eligible quantity or available stock.');
  const refs=v.unitRefs===undefined?[]:v.unitRefs;if(!Array.isArray(refs)||refs.length>500)return fail('lines','Review the selected physical items.');
  const allowed=new Set(x.eligibleUnitRefs),unitRefs=refs.map(u=>{const key=ref(u);if(!allowed.has(key)||usedUnits.has(key)||usedUnits.size>=500)return fail('lines','Choose distinct eligible physical items from the original purchase.');usedUnits.add(key);return key;}).sort();
  if(x.serialized?n!==BigInt(unitRefs.length)*scale:unitRefs.length!==0)return fail('quantity','Select the physical items matching the return quantity.');
  if(x.kind==='GOODS'&&!x.serialized){const total=(demand.get(x.skuId)??0n)+n;if(total>qty(x.currentAvailableBaseQty,false))return fail('quantity','The combined selected quantity exceeds available stock for this product.');demand.set(x.skuId,total);}
  return {sourceLineId,baseQty:text(n),unitRefs};
 });
}
