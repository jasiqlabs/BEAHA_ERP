/** BE15 envelope only: BE13 owns quote normalization and verified monetary facts. */
export class EstimateSaveInputError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.field=field;}
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const max=9223372036854775807n;
function fail(field:string,message:string):never{throw new EstimateSaveInputError(field,message);}
function record(v:unknown,field:string){if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))return fail(field,'Review the estimate details.');return v as Record<string,unknown>;}
export function parseEstimateSaveInput(raw:unknown,editing:boolean){
 const x=record(raw,'estimate'),keys=['quoteInput','reviewedFingerprint','requestKey',...(editing?['expectedVersion']:[])];
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))return fail('estimate','Review the estimate details.');
 const quoteInput=record(x.quoteInput,'quoteInput');
 if(typeof x.requestKey!=='string'||!uuid.test(x.requestKey))return fail('requestKey','Review the original estimate request.');
 if(typeof x.reviewedFingerprint!=='string'||!/^v1\.[1-9][0-9]{0,15}\.[0-9a-f]{64}$/.test(x.reviewedFingerprint))return fail('reviewedFingerprint','Review the current estimate before saving.');
 const v=x.expectedVersion;
 if(editing&&(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>max))return fail('expectedVersion','Refresh the estimate before editing.');
 return {quoteInput,reviewedFingerprint:x.reviewedFingerprint,requestKey:x.requestKey.toLowerCase(),...(editing?{expectedVersion:v as string}:{})};
}
