import type { ProviderKind } from './otp-policy.ts';

const endpoints:Record<ProviderKind,string>={aisensy:'https://backend.aisensy.com/campaign/t1/api/v2',msg91:'https://api.msg91.com/api/v5/widget/sendOtp'};
const statusUrl='https://status.aisensy.com/index.json';
const ttlMs=30000, timeoutMs=2000, maxBytes=262144;
const connectFailures=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH','UND_ERR_CONNECT_TIMEOUT']);
function object(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x);}

// Only explicit, recipient-independent evidence can block all new OTP sends.
function campaignDown(value:unknown):boolean{
  if(!object(value)||!object(value.data)||!object(value.data.attributes)||value.data.attributes.custom_domain!=='status.aisensy.com'||!Array.isArray(value.included))return false;
  const resources=value.included.filter(x=>object(x)&&x.type==='status_page_resource'&&object(x.attributes)&&x.attributes.public_name==='API Campaign');
  if(resources.length!==1)return false;
  const a=resources[0].attributes;
  return a.status_not_updated_since===null&&(a.status==='downtime'||a.status==='maintenance');
}
async function officialCampaignDown(request:typeof fetch,signal:AbortSignal):Promise<boolean>{
  try{
    const r=await request(statusUrl,{method:'GET',redirect:'manual',cache:'no-store',signal});
    if(r.status!==200||!r.body){if(r.body)await r.body.cancel();return false;}
    const reader=r.body.getReader();const chunks:Uint8Array[]=[];let bytes=0;
    try{
      for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes){await reader.cancel();return false;}chunks.push(value);}
      return campaignDown(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    }finally{reader.releaseLock();}
  }catch{return false;} // A missing or malformed status feed is not proof of an outage.
}
async function transportDown(kind:ProviderKind,request:typeof fetch,signal:AbortSignal):Promise<boolean>{
  try{
    const r=await request(endpoints[kind],{method:'HEAD',redirect:'manual',cache:'no-store',signal});
    if(r.body)await r.body.cancel();
    // An unsupported method, auth challenge, redirect or 2xx is inconclusive, never proof of delivery.
    return [502,503,504].includes(r.status);
  }catch(e){
    const cause=object(e)?e.cause:undefined;
    return object(cause)&&typeof cause.code==='string'&&connectFailures.has(cause.code);
  }
}

/** Lazy process-local single-flight check; no timer, recipient, credentials or paid probe. */
export function createOtpAvailability(kind:ProviderKind,request:typeof fetch=(input,init)=>fetch(input,init),clock=()=>performance.now()):()=>Promise<boolean>{
  let cached:{until:number;down:boolean}|undefined;
  let pending:Promise<boolean>|undefined;
  return async()=>{
    if(cached&&clock()<cached.until)return cached.down;
    if(!pending){
      const signal=AbortSignal.timeout(timeoutMs);
      pending=Promise.all([transportDown(kind,request,signal),kind==='aisensy'?officialCampaignDown(request,signal):Promise.resolve(false)])
        .then(results=>{const down=results.some(Boolean);cached={until:clock()+ttlMs,down};return down;})
        .finally(()=>{pending=undefined;});
    }
    return pending;
  };
}
