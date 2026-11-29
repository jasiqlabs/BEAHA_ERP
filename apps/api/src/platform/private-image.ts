import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { open, realpath, stat, unlink } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import sharp from 'sharp';

export const MAX_PRIVATE_IMAGE_BYTES=5*1024*1024;
const PIXELS=12_000_000;
const REF=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export type PrivateImageType='image/jpeg'|'image/png';
export class ImageFault extends Error {
 readonly kind:'INVALID'|'UNAVAILABLE'|'BUSY';
 constructor(kind:'INVALID'|'UNAVAILABLE'|'BUSY'){super(kind);this.name='ImageFault';this.kind=kind;}
}
export type PrivateImage={bytes:Buffer;contentType:PrivateImageType;sha256:Buffer};
let decoding=0;
export async function decodePrivateImage(input:Buffer,claimed:unknown):Promise<PrivateImage>{
 if(!Buffer.isBuffer(input)||input.length<1||input.length>MAX_PRIVATE_IMAGE_BYTES||(claimed!=='image/jpeg'&&claimed!=='image/png'))throw new ImageFault('INVALID');
 if(decoding>=2)throw new ImageFault('BUSY');
 decoding++;
 try{
  const image=sharp(input,{failOn:'warning',limitInputPixels:PIXELS,sequentialRead:true});
  const meta=await image.metadata();
  const type=meta.format==='jpeg'?'image/jpeg':meta.format==='png'?'image/png':null;
  if(type!==claimed||!meta.width||!meta.height||meta.width*meta.height>PIXELS||(meta.pages??1)!==1)throw new ImageFault('INVALID');
  // Re-encode fully decoded pixels; never preserve EXIF, GPS, ICC or trailing input bytes.
  const bytes=await image.autoOrient().resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:85}).toBuffer();
  if(!bytes.length||bytes.length>MAX_PRIVATE_IMAGE_BYTES)throw new ImageFault('INVALID');
  return {bytes,contentType:'image/jpeg',sha256:createHash('sha256').update(bytes).digest()};
 }catch(e){if(e instanceof ImageFault)throw e;throw new ImageFault('INVALID');}
 finally{decoding--;}
}
/** Server-owned storage boundary. Never return a provider URL or credential. */
export interface PrivateImageStore {
 ready():Promise<void>;
 newRef():string;
 write(ref:string,bytes:Buffer):Promise<void>;
 read(ref:string,size:number,hash:Buffer):Promise<Buffer>;
 remove(ref:string):Promise<void>;
}
export class PrivateImages implements PrivateImageStore {
 private readonly configuredDir:string|undefined;
 private readonly enabled:boolean;
 private readonly allowWindows:boolean;
 constructor(configuredDir:string|undefined,enabled:boolean,allowWindows=false){
  this.configuredDir=configuredDir;
  this.enabled=enabled;
  this.allowWindows=allowWindows;
 }
 async directory():Promise<string>{
  const dir=this.configuredDir;
  if(!this.enabled||!dir||!isAbsolute(dir))throw new ImageFault('UNAVAILABLE');
  try{
   const canonical=await realpath(dir),info=await stat(canonical);
   if(canonical!==resolve(dir)||!info.isDirectory())throw new Error('unsafe directory');
   if(!this.allowWindows&&(process.platform==='win32'||(info.mode&0o077)!==0||process.getuid?.()!==info.uid))throw new Error('unsafe directory');
   return canonical;
  }catch{throw new ImageFault('UNAVAILABLE');}
 }
 async ready(){await this.directory();}
 newRef(){return randomUUID();}
 private async path(ref:string){if(!REF.test(ref))throw new ImageFault('UNAVAILABLE');return join(await this.directory(),ref);}
 async write(ref:string,bytes:Buffer){
  const path=await this.path(ref);
  if(!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>MAX_PRIVATE_IMAGE_BYTES)throw new ImageFault('INVALID');
  let created=false;
  try{
   const file=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);created=true;
   try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}
   if(process.platform!=='win32'){const dir=await open(await this.directory(),constants.O_RDONLY|constants.O_DIRECTORY);try{await dir.sync();}finally{await dir.close();}}
  }catch{
   // Never remove a pre-existing file after O_EXCL fails. Only clean up the file this call created.
   if(created)try{await unlink(path);}catch{/* expired reservation cleanup remains the fallback */}
   throw new ImageFault('UNAVAILABLE');
  }
 }
 async read(ref:string,size:number,hash:Buffer):Promise<Buffer>{
  if(!Number.isSafeInteger(size)||size<1||size>MAX_PRIVATE_IMAGE_BYTES||!Buffer.isBuffer(hash)||hash.length!==32)throw new ImageFault('UNAVAILABLE');
  try{
   const file=await open(await this.path(ref),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   try{
    const info=await file.stat();if(!info.isFile()||info.size!==size||(!this.allowWindows&&(info.mode&0o077)!==0))throw new Error('unsafe file');
    const bytes=Buffer.alloc(size+1);let n=0;
    while(n<bytes.length){const part=await file.read(bytes,n,bytes.length-n,n);if(!part.bytesRead)break;n+=part.bytesRead;}
    const data=bytes.subarray(0,n);if(n!==size||!createHash('sha256').update(data).digest().equals(hash))throw new Error('invalid file');return data;
   }finally{await file.close();}
  }catch{throw new ImageFault('UNAVAILABLE');}
 }
 async remove(ref:string){try{await unlink(await this.path(ref));}catch(e){if(!e||typeof e!=='object'||!('code'in e)||e.code!=='ENOENT')throw new ImageFault('UNAVAILABLE');}}
}
