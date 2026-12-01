import { randomBytes } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';

/** One bounded, redacted operational event per API request. Never log request
 * URLs, headers, cookies, bodies, arbitrary error messages, SQL or user data. */
type RequestLike={method?:unknown;url?:unknown;route?:{path?:unknown};headers?:Readonly<Record<string,unknown>>};
type ResponseLike={statusCode:number;once:(event:'finish'|'close',listener:()=>void)=>unknown};
type Level='info'|'warn'|'error';
type Observation={supportRef:string;operation:string;method:string;started:number;failure?:{category:string;cause:string;status:number};finished?:boolean;actorRef?:string;transactionRetries?:number;attached:boolean;passiveRead:boolean};
const scope=new AsyncLocalStorage<Observation>();
const requests=new WeakMap<object,Observation>();
const methods=new Set(['GET','HEAD','POST','PATCH','PUT','DELETE','OPTIONS']);
const groups=new Set(['auth','identity','locations','employees','attendance','payroll','products','product-masters','product-tax','tax-policies','catalog','customers','inventory','purchases','suppliers','stock-transfers','discounts','coupons','wallet','delivery','pos','sales','billing','finance-do','estimates','sales-returns','purchase-returns','leads','complaints','journals','reports','dashboard','health']);
const diagnosticCodes=new Set(['23502','23503','23505','23514','23P01','40001','40P01','55P03','57014','53300','57P01','ECONNRESET','ECONNREFUSED','ETIMEDOUT','EPIPE','ENOTFOUND','EADDRINUSE']);
const ref=()=>randomBytes(6).toString('hex').toUpperCase();
const category=(v:unknown)=>typeof v==='string'&&/^[A-Z][A-Z0-9_]{0,79}$/.test(v)?v:'UNEXPECTED';
export function failureCategory(error:unknown){
 const code=error&&typeof error==='object'&&'code' in error?error.code:null;
 if(typeof code==='string'&&diagnosticCodes.has(code))return code;
 if(error instanceof TypeError)return 'TYPE_ERROR';
 if(error instanceof RangeError)return 'RANGE_ERROR';
 if(error instanceof SyntaxError)return 'SYNTAX_ERROR';
 return 'OTHER';
}
function write(level:Level,event:Readonly<Record<string,unknown>>){
 const line=JSON.stringify({at:new Date().toISOString(),severity:level,...event});
 if(level==='error')console.error(line);else if(level==='warn')console.warn(line);else console.info(line);
}
function create(req:RequestLike,attached:boolean):Observation{
 // Only a fixed route group is retained. Query values and dynamic identifiers
 // are never copied into diagnostics.
 const path=typeof req.url==='string'?req.url.split('?',1)[0]:'';
 const group=/^\/api\/v1\/([a-z-]+)(?:\/|$)/.exec(path)?.[1];
 return {supportRef:ref(),method:typeof req.method==='string'&&methods.has(req.method)?req.method:'OTHER',operation:group&&groups.has(group)?group:'unmatched',started:performance.now(),attached,passiveRead:(req.method==='GET'||req.method==='HEAD')&&req.headers?.['x-beaha-activity']==='passive'};
}
function operation(req:RequestLike,o:Observation){
 // Express route.path is the registered template, not the requested URL.
 const route=req.route?.path;
 return typeof route==='string'&&route.length<=160&&/^\/api\/v1\/[a-zA-Z0-9/_:.{}*-]+$/.test(route)&&!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(route)?route:o.operation;
}
export function observeHttp(req:RequestLike,res:ResponseLike,next:()=>void){
 if(typeof req.url!=='string'||!/^\/api\/v1(?:\/|\?|$)/.test(req.url)){next();return;}
 const o=create(req,true);requests.set(req,o);
 let done=false;
 function finish(aborted:boolean){
  if(done)return;done=true;o.finished=true;
  const status=aborted?499:res.statusCode;
  // Successful infrastructure probes are intentionally omitted; failures
  // remain visible. No unbounded in-process metrics or retry worker.
  if(o.operation==='health'&&status<400&&!o.failure)return;
  write(status>=500||(o.failure?.status??0)>=500?'error':status>=400||o.failure?'warn':'info',{category:'HTTP_OPERATION',supportRef:o.supportRef,method:o.method,operation:operation(req,o),status,durationMs:Math.max(0,Math.round(performance.now()-o.started)),...(o.actorRef?{actorRef:o.actorRef}:{}),...(o.transactionRetries?{transactionRetries:o.transactionRetries}:{}),...(o.failure?{failure:o.failure.category,cause:o.failure.cause,failureStatus:o.failure.status}:{})});
 }
 res.once('finish',()=>finish(false));res.once('close',()=>finish(true));
 scope.run(o,next);
}
/** The identity owner supplies a domain-separated keyed opaque reference
 * only after the current session is validated. Never a mobile, token or user UUID. */
export function bindObservedActor(actorRef:string){
 const o=scope.getStore();if(o&&/^[a-f0-9]{32}$/.test(actorRef))o.actorRef=actorRef;
}
/** A passive read may suppress session touch only; never relax auth, scope,
 * CSRF, expiry or business checks. Mutations cannot be classified passive. */
export function isPassiveReadRequest(){return scope.getStore()?.passiveRead===true;}
export function recordTransactionRetry(){
 const o=scope.getStore();if(o)o.transactionRetries=Math.min((o.transactionRetries??0)+1,999);
}
/** Global exception filter, including parser failures and late response failures. */
export function observeHttpFailure(req:RequestLike,status:number,code:string,error:unknown){
 const o=requests.get(req)??create(req,false);
 o.failure={category:category(code),cause:status>=500?failureCategory(error):'EXPECTED',status};
 if(o.finished)write(status>=500?'error':'warn',{category:'HTTP_AFTER_RESPONSE_FAILED',supportRef:o.supportRef,method:o.method,operation:operation(req,o),failure:o.failure.category,cause:o.failure.cause,failureStatus:status});
 if(!o.attached)write(status>=500?'error':'warn',{category:'HTTP_OPERATION',supportRef:o.supportRef,method:o.method,operation:operation(req,o),status,durationMs:0,failure:o.failure.category,cause:o.failure.cause});
 return o.supportRef;
}
/** Domain diagnostics use the same request correlation when available;
 * background work gets a new opaque reference. Only fixed categories and
 * finite safe metadata are accepted, never arbitrary log objects. */
export function operationDiagnostic(level:'warn'|'error',event:string,error?:unknown,provider?:unknown,outcome?:unknown){
 const o=scope.getStore();
 write(level,{category:category(event),supportRef:o?.supportRef??ref(),operation:o?.operation??'background',...(error===undefined?{}:{cause:failureCategory(error)}),...(provider==='aisensy'||provider==='msg91'?{provider}:{}),...(typeof outcome==='string'&&['accepted','rejected','unknown','unavailable','match','no_match'].includes(outcome)?{outcome}:{})});
}
