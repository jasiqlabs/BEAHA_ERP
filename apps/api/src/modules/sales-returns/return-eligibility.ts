/** BE16 eligibility only: no tax/refund formula or stock mutation. */
export class ReturnEligibilityError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='ReturnEligibilityError';this.field=field;}
}
const fail=(field:string,message:string):never=>{throw new ReturnEligibilityError(field,message);};
const scale=1000000n;
const ref=(v:unknown):string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)?v.toLowerCase():fail('lines','Choose an original invoice item.');
function qty(v:unknown,positive=true):bigint{
 if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return fail('quantity','Enter a valid quantity with up to six decimal places.');
 const [w='0',f='']=v.split('.'),n=BigInt(w)*scale+BigInt(f.padEnd(6,'0'));if(positive&&n===0n)return fail('quantity','Enter a positive quantity.');return n;
}
function text(n:bigint){const f=(n%scale).toString().padStart(6,'0').replace(/0+$/,'');return (n/scale).toString()+(f?'.'+f:'');}
export type OriginalReturnLine={sourceLineId:string;kind:'GOODS'|'SERVICE';serialized:boolean;baseQty:string;unitRefs:readonly string[]};
export type PriorReturnLine={sourceLineId:string;baseQty:string;unitRef:string|null};
export type ReturnCondition='RESALABLE'|'NON_RESALABLE'|'NOT_APPLICABLE';
export type EligibleReturnLine={sourceLineId:string;kind:'GOODS'|'SERVICE';serialized:boolean;remainingBaseQty:string;eligibleUnitRefs:string[]};
/** Original and prior facts are server-owned; current sold refs come only from BE07. */
export function buildReturnEligibility(original:readonly OriginalReturnLine[],prior:readonly PriorReturnLine[],currentSoldRefs:readonly string[]):EligibleReturnLine[]{
 if(!original.length||original.length>100||currentSoldRefs.length>500)return fail('lines','Original invoice items are unavailable.');
 const source=new Map<string,{line:OriginalReturnLine;total:bigint;returned:bigint;units:Set<string>;returnedUnits:Set<string>}>(),all=new Set<string>();
 for(const l of original){const key=ref(l.sourceLineId),total=qty(l.baseQty);if(source.has(key)||!['GOODS','SERVICE'].includes(l.kind)||typeof l.serialized!=='boolean'||l.kind==='SERVICE'&&l.serialized||!Array.isArray(l.unitRefs))return fail('lines','Review the original invoice items.');
  const units=new Set<string>();for(const raw of l.unitRefs){const u=ref(raw);if(all.has(u)||all.size>=500)return fail('lines','Original physical item details are inconsistent.');all.add(u);units.add(u);}
  if(l.serialized?total!==BigInt(units.size)*scale:units.size!==0)return fail('lines','Original physical item quantities are inconsistent.');source.set(key,{line:l,total,returned:0n,units,returnedUnits:new Set()});
 }
 for(const r of prior){const x=source.get(ref(r.sourceLineId)),n=qty(r.baseQty);if(!x)return fail('lines','Previous return history is inconsistent.');
  if(x.line.serialized){const u=ref(r.unitRef);if(n!==scale||!x.units.has(u)||x.returnedUnits.has(u))return fail('lines','Previous physical return history is inconsistent.');x.returnedUnits.add(u);}else if(r.unitRef!==null)return fail('lines','Previous return history is inconsistent.');
  x.returned+=n;if(x.returned>x.total)return fail('quantity','Previous return quantities exceed the original invoice.');
 }
 const current=new Set<string>();for(const raw of currentSoldRefs){const u=ref(raw);if(!all.has(u)||current.has(u))return fail('lines','Current physical item details are inconsistent.');current.add(u);}
 return [...source].map(([sourceLineId,x])=>{const eligibleUnitRefs=[...x.units].filter(u=>current.has(u)&&!x.returnedUnits.has(u)).sort();return {sourceLineId,kind:x.line.kind,serialized:x.line.serialized,remainingBaseQty:text(x.total-x.returned),eligibleUnitRefs};});
}
/** Validate the complete selection, allowing different conditions on the same original line. */
export function validateReturnSelection(eligible:readonly EligibleReturnLine[],raw:unknown){
 if(!Array.isArray(raw)||!raw.length||raw.length>100)return fail('lines','Select between 1 and 100 return items.');
 const source=new Map(eligible.map(x=>[x.sourceLineId,x])),totals=new Map<string,bigint>(),used=new Set<string>();
 return raw.map((value:unknown)=>{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['sourceLineId','baseQty','unitRefs','condition'].includes(k)))return fail('lines','Review the selected return items.');
  const v=value as Record<string,unknown>,sourceLineId=ref(v.sourceLineId),x=source.get(sourceLineId),n=qty(v.baseQty);
  if(!x)return fail('lines','Choose an eligible item from the original invoice.');
  const condition=v.condition;if(condition!=='RESALABLE'&&condition!=='NON_RESALABLE'&&condition!=='NOT_APPLICABLE')return fail('condition','Choose the correct item condition.');
  if((x.kind==='SERVICE')!==(condition==='NOT_APPLICABLE'))return fail('condition','Choose the correct item condition.');
  const values=v.unitRefs===undefined?[]:v.unitRefs;if(!Array.isArray(values)||values.length>500)return fail('lines','Review the selected physical items.');
  const allowed=new Set(x.eligibleUnitRefs),unitRefs=values.map(u=>{const k=ref(u);if(!allowed.has(k)||used.has(k)||used.size>=500)return fail('lines','Choose distinct eligible original physical items.');used.add(k);return k;}).sort();
  if(x.serialized?n!==BigInt(unitRefs.length)*scale:unitRefs.length!==0)return fail('quantity','Select the physical items matching the return quantity.');
  const sum=(totals.get(sourceLineId)??0n)+n;if(sum>qty(x.remainingBaseQty,false))return fail('quantity','The return exceeds the remaining eligible quantity.');totals.set(sourceLineId,sum);
  return {sourceLineId,baseQty:text(n),unitRefs,condition:condition as ReturnCondition};
 });
}
