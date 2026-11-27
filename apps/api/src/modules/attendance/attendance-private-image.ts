/** Attendance adapter retains the existing activation gate and isolated volume. */
import {PrivateImages} from '../../platform/private-image.ts';
export {ImageFault,decodePrivateImage as decodeSelfie,MAX_PRIVATE_IMAGE_BYTES as MAX_SELFIE_BYTES} from '../../platform/private-image.ts';
export type {PrivateImage,PrivateImageType as SelfieType} from '../../platform/private-image.ts';
export class AttendancePrivateImages extends PrivateImages {
 constructor(env:Readonly<Record<string,string|undefined>>){super(env.BEAHA_ATTENDANCE_PRIVATE_DIR,env.BEAHA_ATTENDANCE_COLLECTION_ENABLED==='true');}
}
