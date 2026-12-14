import {createPrivateKey,createHash,randomUUID,sign} from 'node:crypto';
import type {KeyObject} from 'node:crypto';
import {ImageFault,MAX_PRIVATE_IMAGE_BYTES} from './private-image.ts';
import type {PrivateImageStore} from './private-image.ts';

const TOKEN='https://oauth2.googleapis.com/token';
const SCOPE='https://www.googleapis.com/auth/devstorage.read_write';
const ROOT='https://storage.googleapis.com';
const REF=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const unavailable=()=>new ImageFault('UNAVAILABLE');
type Env=Readonly<Record<string,string|undefined>>;
type Credential={email:string;key:KeyObject;bucket:string};
type Access={token:string;until:number};
type ImageNamespace='inventory'|'delivery'|'attendance'|'products';
function settings(env:Env,namespace:ImageNamespace):Credential|undefined{
 const email=env.FIREBASE_CLIENT_EMAIL,bucket=namespace==='delivery'?env.BEAHA_DELIVERY_STORAGE_BUCKET:namespace==='attendance'?(env.BEAHA_ATTENDANCE_STORAGE_BUCKET??env.FIREBASE_STORAGE_BUCKET??env.BEAHA_INVENTORY_STORAGE_BUCKET):namespace==='products'?(env.BEAHA_PRODUCT_STORAGE_BUCKET??env.FIREBASE_STORAGE_BUCKET??env.BEAHA_INVENTORY_STORAGE_BUCKET):(env.BEAHA_INVENTORY_STORAGE_BUCKET??env.FIREBASE_STORAGE_BUCKET),pem=env.FIREBASE_PRIVATE_KEY;
 if(!email||!email.endsWith('.iam.gserviceaccount.com')||!/^[a-z0-9._%+-]+@[a-z0-9.-]+$/i.test(email)||!bucket||bucket.length>222||!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(bucket)||!pem)return;
 try{const key=createPrivateKey(pem.replace(/\\n/g,'\n'));if(key.asymmetricKeyType!=='rsa'||(key.asymmetricKeyDetails?.modulusLength??0)<2048)return;return {email,key,bucket};}catch{return;}
}
function encoded(value:unknown){return Buffer.from(JSON.stringify(value)).toString('base64url');}
async function bounded(response:Response,max:number):Promise<Buffer>{
 const len=response.headers.get('content-length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>max)){await response.body?.cancel();throw unavailable();}
 if(!response.body)throw unavailable();
 const reader=response.body.getReader(),parts:Buffer[]=[];let total=0;
 try{while(true){const item=await reader.read();if(item.done)break;total+=item.value.byteLength;if(total>max)throw unavailable();parts.push(Buffer.from(item.value));}return Buffer.concat(parts,total);}
 finally{try{await reader.cancel();}catch{/* no response body leaked */}reader.releaseLock();}
}
/** Firebase-associated Google Cloud Storage bucket via official JSON API.
 * Server-only service-account OAuth; fixed hosts, no public/download-token URLs.
 * Use a dedicated bucket with uniform access, public access prevention and least privilege IAM.
 * No SDK lockfile change; Node crypto implements the documented RS256 service-account assertion.
 */
export class FirebaseInventoryImages implements PrivateImageStore {
 private readonly config:Credential|undefined;
 private readonly fetcher:typeof fetch;
 private access:Access|undefined;
 private renewing:Promise<Access>|undefined;
 private active=0;
 private readonly namespace:ImageNamespace;
 constructor(env:Env,fetcher:typeof fetch=fetch,namespace:ImageNamespace='inventory'){this.namespace=namespace;this.config=settings(env,namespace);this.fetcher=fetcher;}
 async ready(){if(!this.config)throw unavailable();}
 newRef(){return randomUUID();}
 private name(ref:string){if(!REF.test(ref))throw unavailable();return this.namespace+'/'+ref;}
 private async refresh():Promise<Access>{
  const c=this.config;if(!c)throw unavailable();
  const now=Math.floor(Date.now()/1000);
  const unsigned=encoded({alg:'RS256',typ:'JWT'})+'.'+encoded({iss:c.email,scope:SCOPE,aud:TOKEN,iat:now,exp:now+300});
  const assertion=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),c.key).toString('base64url');
  const response=await this.fetcher(TOKEN,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
  if(!response.ok){await response.body?.cancel();throw unavailable();}
  const value=JSON.parse((await bounded(response,16384)).toString('utf8')) as {access_token?:unknown;expires_in?:unknown;token_type?:unknown};
  if(typeof value.access_token!=='string'||!value.access_token||value.access_token.length>8192||/[\s\u0000-\u001f]/.test(value.access_token)||value.token_type!=='Bearer'||typeof value.expires_in!=='number'||!Number.isSafeInteger(value.expires_in)||value.expires_in<60||value.expires_in>3600)throw unavailable();
  return {token:value.access_token,until:Date.now()+value.expires_in*1000-30000};
 }
 private async token(){
  if(this.access&&this.access.until>Date.now())return this.access.token;
  if(!this.renewing)this.renewing=this.refresh().then(a=>{this.access=a;return a;}).finally(()=>{this.renewing=undefined;});
  return (await this.renewing).token;
 }
 private async use<T>(work:()=>Promise<T>):Promise<T>{
  await this.ready();if(this.active>=8)throw new ImageFault('BUSY');this.active++;
  try{return await work();}catch(e){if(e instanceof ImageFault)throw e;throw unavailable();}finally{this.active--;}
 }
 private object(ref:string){return ROOT+'/storage/v1/b/'+encodeURIComponent(this.config!.bucket)+'/o/'+encodeURIComponent(this.name(ref));}
 private async call(url:string,init:RequestInit={}){
  const token=await this.token();
  const response=await this.fetcher(url,{...init,headers:{...init.headers,Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(response.status===401&&this.access?.token===token)this.access=undefined;
  return response;
 }
 async write(ref:string,bytes:Buffer){
  if(!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>MAX_PRIVATE_IMAGE_BYTES)throw new ImageFault('INVALID');
  await this.use(async()=>{
   const url=ROOT+'/upload/storage/v1/b/'+encodeURIComponent(this.config!.bucket)+'/o?'+new URLSearchParams({uploadType:'media',name:this.name(ref),ifGenerationMatch:'0'});
   const response=await this.call(url,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:new Uint8Array(bytes)});
   // Never overwrite an existing object or issue a public access token.
   if(!response.ok){await response.body?.cancel();throw unavailable();}
   await response.body?.cancel();
  });
 }
 async read(ref:string,size:number,hash:Buffer):Promise<Buffer>{
  if(!Number.isSafeInteger(size)||size<1||size>MAX_PRIVATE_IMAGE_BYTES||!Buffer.isBuffer(hash)||hash.length!==32)throw unavailable();
  return this.use(async()=>{
   const response=await this.call(this.object(ref)+'?alt=media');
   if(!response.ok){await response.body?.cancel();throw unavailable();}
   const bytes=await bounded(response,size);
   if(bytes.length!==size||!createHash('sha256').update(bytes).digest().equals(hash))throw unavailable();
   return bytes;
  });
 }
 async remove(ref:string){
  await this.use(async()=>{
   const response=await this.call(this.object(ref),{method:'DELETE'});
   await response.body?.cancel();if(!response.ok&&response.status!==404)throw unavailable();
  });
 }
}

export class FirebaseAttendanceImages extends FirebaseInventoryImages {
 constructor(env:Env,fetcher:typeof fetch=fetch){super(env,fetcher,'attendance');}
}
