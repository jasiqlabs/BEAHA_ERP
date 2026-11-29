/** Attendance adapter retains the existing activation gate and isolated volume, with cloud storage support. */
import {PrivateImages} from '../../platform/private-image.ts';
import type {PrivateImageStore} from '../../platform/private-image.ts';
import {FirebaseAttendanceImages} from '../../platform/firebase-inventory-images.ts';
export {ImageFault,decodePrivateImage as decodeSelfie,MAX_PRIVATE_IMAGE_BYTES as MAX_SELFIE_BYTES} from '../../platform/private-image.ts';
export type {PrivateImage,PrivateImageType as SelfieType} from '../../platform/private-image.ts';
export class AttendancePrivateImages implements PrivateImageStore {
 private readonly local:PrivateImages;
 private readonly cloud:FirebaseAttendanceImages|undefined;
 private readonly provider:'firebase'|'local';

 constructor(env:Readonly<Record<string,string|undefined>>){
  const allowWin=env.BEAHA_ATTENDANCE_ALLOW_WINDOWS==='true'||env.BEAHA_ALLOW_WINDOWS_STORAGE==='true';
  this.local=new PrivateImages(env.BEAHA_ATTENDANCE_PRIVATE_DIR,env.BEAHA_ATTENDANCE_COLLECTION_ENABLED==='true',allowWin);
  this.provider=env.BEAHA_ATTENDANCE_STORAGE_PROVIDER==='firebase'?'firebase':'local';
  if(this.provider==='firebase'&&env.BEAHA_ATTENDANCE_COLLECTION_ENABLED==='true'){
   this.cloud=new FirebaseAttendanceImages(env);
  }
 }

 async directory():Promise<string>{
  return this.local.directory();
 }

 async ready():Promise<void>{
  if(this.provider==='firebase'&&this.cloud){
   await this.cloud.ready();
   return;
  }
  await this.local.ready();
 }

 newRef():string{
  return this.provider==='firebase'&&this.cloud?this.cloud.newRef():this.local.newRef();
 }

 async write(ref:string,bytes:Buffer):Promise<void>{
  if(this.provider==='firebase'&&this.cloud){
   await this.cloud.write(ref,bytes);
   return;
  }
  await this.local.write(ref,bytes);
 }

 async read(ref:string,size:number,hash:Buffer):Promise<Buffer>{
  if(this.provider==='firebase'&&this.cloud){
   return this.cloud.read(ref,size,hash);
  }
  return this.local.read(ref,size,hash);
 }

 async remove(ref:string):Promise<void>{
  if(this.provider==='firebase'&&this.cloud){
   await this.cloud.remove(ref);
   return;
  }
  await this.local.remove(ref);
 }
}
