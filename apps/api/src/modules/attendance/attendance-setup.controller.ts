import { Body, Controller, Get, Header, HttpCode, Inject, Param, Put, Query, Req } from '@nestjs/common';
import { IdentityAuthService, browserCookie, requireOrigin } from '../identity/public.ts';
import { AttendanceSetupService } from './attendance-setup-service.ts';
import { AttendanceMarkService } from './attendance-mark-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('attendance')
export class AttendanceSetupController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(AttendanceSetupService) private readonly service:AttendanceSetupService,@Inject(AttendanceMarkService) private readonly marks:AttendanceMarkService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('branches') @Header('Cache-Control','no-store')
 branches(@Req() req:Request,@Query() q:unknown){return this.service.branches(this.read(req),q);}
 @Get('settings/:branchId') @Header('Cache-Control','no-store')
 settings(@Req() req:Request,@Param('branchId') branchId:string){return this.service.settings(this.read(req),branchId);}
 @Put('settings/:branchId') @HttpCode(200) @Header('Cache-Control','no-store')
 saveSettings(@Req() req:Request,@Param('branchId') branchId:string,@Body() body:unknown){return this.service.saveSettings(this.write(req),branchId,body);}
 @Get('roster') @Header('Cache-Control','no-store')
 roster(@Req() req:Request,@Query() q:unknown){return this.service.roster(this.read(req),q);}
 @Put('roster') @HttpCode(200) @Header('Cache-Control','no-store')
 saveRoster(@Req() req:Request,@Query() query:unknown,@Body() body:unknown){return this.service.saveRoster(this.write(req),query,body);}
 @Get('operations/:key') @Header('Cache-Control','no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){if(q&&typeof q==='object'&&!Array.isArray(q)&&Object.keys(q).length===1&&'action' in q&&(q.action==='attendance.own.mark'||q.action==='attendance.own.clock_out'))return this.marks.operation(this.read(req),key,q.action==='attendance.own.clock_out'?'CLOCK_OUT':'CLOCK_IN');return this.service.operation(this.read(req),key,q);}
}
