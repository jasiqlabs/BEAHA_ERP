import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {changeComplaint,complaintBranchOptions,complaintDashboard,complaintDetail,complaintHistory,complaintOperationStatus,createComplaint,listComplaints,lookupComplaint} from './complaint-service.ts';
type Request={headers:Record<string,string|string[]|undefined>;ip?:string;socket:{remoteAddress?:string}};
@Controller('complaints')
export class ComplaintsController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService){}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view'],interactive:true},(tx,a)=>listComplaints(tx,a,raw));}
 @Get('options/branches') @Header('Cache-Control','private, no-store')
 branches(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view'],interactive:true},(tx,a)=>complaintBranchOptions(tx,a,raw));}
 @Get('dashboard') @Header('Cache-Control','private, no-store')
 dashboard(@Req() req:Request,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view','complaints.dashboard.view'],interactive:true},(tx,a)=>complaintDashboard(tx,a,raw));}
 @Get('lookup') @Header('Cache-Control','private, no-store')
 async lookup(@Req() req:Request,@Query() raw:unknown){
  const r=await this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view','complaints.lookup','customers.lookup'],interactive:true},(tx,a)=>lookupComplaint(tx,a,raw,req.ip??req.socket.remoteAddress));
  if(!r.allowed)throw new ApiFault(429,{code:'CUSTOMER_LOOKUP_LIMIT',message:'Too many lookups. Wait before trying again.',retryAfterSeconds:60});
  return {items:r.items};
 }
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view'],interactive:true},(tx,a)=>complaintOperationStatus(tx,a,key,raw));}
 @Get(':id/history') @Header('Cache-Control','private, no-store')
 history(@Req() req:Request,@Param('id') target:string,@Query() raw:unknown){return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view','complaints.history'],interactive:true},(tx,a)=>complaintHistory(tx,a,target,raw));}
 @Get(':id') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('id') target:string){return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view'],interactive:true},(tx,a)=>complaintDetail(tx,a,target));}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
 create(@Req() req:Request,@Body() raw:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view','complaints.create'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>createComplaint(tx,a,raw));
 }
 @Patch(':id') @HttpCode(200) @Header('Cache-Control','private, no-store')
 edit(@Req() req:Request,@Param('id') target:string,@Body() raw:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view','complaints.edit'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>changeComplaint(tx,a,target,raw,'complaints.edit'));
 }
 @Post(':id/resolve') @HttpCode(200) @Header('Cache-Control','private, no-store')
 resolve(@Req() req:Request,@Param('id') target:string,@Body() raw:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return this.auth.authorize(browserCookie(req.headers),{actions:['complaints.view','complaints.resolve'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>changeComplaint(tx,a,target,raw,'complaints.resolve'));
 }
}
