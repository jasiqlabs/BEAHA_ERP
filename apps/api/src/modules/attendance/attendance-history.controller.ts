import {Controller,Get,Header,Inject,Param,Query,Req,StreamableFile} from '@nestjs/common';
import {browserCookie} from '../identity/public.ts';
import {AttendanceHistoryService} from './attendance-history-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('attendance')
export class AttendanceHistoryController{
 constructor(@Inject(AttendanceHistoryService) private readonly service:AttendanceHistoryService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 @Get('me/history') @Header('Cache-Control','no-store')
 own(@Req() req:Request,@Query() q:unknown){return this.service.own(this.read(req),q);}
 @Get('records/branches') @Header('Cache-Control','no-store')
 branches(@Req() req:Request,@Query() q:unknown){return this.service.branches(this.read(req),q);}
 @Get('records') @Header('Cache-Control','no-store')
 records(@Req() req:Request,@Query() q:unknown){return this.service.records(this.read(req),q);}
 @Get('records/:id/selfie') @Header('Cache-Control','private, no-store, max-age=0') @Header('Cross-Origin-Resource-Policy','same-origin') @Header('X-Content-Type-Options','nosniff')
 async selfie(@Req() req:Request,@Param('id') record:string){const image=await this.service.selfie(this.read(req),record);return new StreamableFile(image.bytes,{type:image.contentType,disposition:'inline',length:image.bytes.length});}
 @Get('records/:id/clock-out-selfie') @Header('Cache-Control','private, no-store, max-age=0') @Header('Cross-Origin-Resource-Policy','same-origin') @Header('X-Content-Type-Options','nosniff')
 async clockOutSelfie(@Req() req:Request,@Param('id') record:string){const image=await this.service.selfie(this.read(req),record,true);return new StreamableFile(image.bytes,{type:image.contentType,disposition:'inline',length:image.bytes.length});}
}
