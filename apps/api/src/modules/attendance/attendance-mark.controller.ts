import {Body,Controller,Get,Header,HttpCode,Inject,Post,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {AttendanceMarkService} from './attendance-mark-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('attendance')
export class AttendanceMarkController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(AttendanceMarkService) private readonly service:AttendanceMarkService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request,raw=false){
  const type=req.headers['content-type'];
  if(raw&&type!=='image/jpeg'&&type!=='image/png')throw new ApiFault(415,{code:'INVALID_CONTENT',message:'Select a valid JPEG or PNG selfie.'});
  // The existing origin/Fetch Metadata guard also checks JSON content type. For the
  // separately allowlisted binary upload, apply its origin checks with the validated media type.
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],raw?'application/json':type);
  return {...this.read(req),csrf:req.headers['x-csrf-token']};
 }
 @Get('me/context') @Header('Cache-Control','no-store')
 context(@Req() req:Request){return this.service.context(this.read(req));}
 @Post('me/selfie') @HttpCode(201) @Header('Cache-Control','no-store')
 stage(@Req() req:Request,@Body() body:unknown){return this.service.stage(this.write(req,true),body,req.headers['content-type']);}
 @Post('marks') @HttpCode(200) @Header('Cache-Control','no-store')
 mark(@Req() req:Request,@Body() body:unknown){return this.service.mark(this.write(req),body);}
 @Post('me/clock-out/selfie') @HttpCode(201) @Header('Cache-Control','no-store')
 stageClockOut(@Req() req:Request,@Body() body:unknown){return this.service.stage(this.write(req,true),body,req.headers['content-type'],'CLOCK_OUT');}
 @Post('clock-out') @HttpCode(200) @Header('Cache-Control','no-store')
 clockOut(@Req() req:Request,@Body() body:unknown){return this.service.mark(this.write(req),body,'CLOCK_OUT');}
}
