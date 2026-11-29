import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req,StreamableFile,UploadedFile,UseInterceptors} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {IdentityAuthService,browserCookie,requireOrigin,invalid} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {DeliveryService} from './delivery-service.ts';
import {DeliveryRead} from './delivery-read.ts';
import {DeliveryPhotoService} from './delivery-photo.ts';
type Request={headers:Record<string,string|string[]|undefined>};
@Controller('delivery')
export class DeliveryController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(DeliveryService) private readonly service:DeliveryService,@Inject(DeliveryRead) private readonly reads:DeliveryRead,@Inject(DeliveryPhotoService) private readonly photos:DeliveryPhotoService){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request,multipart=false){
  const type=req.headers['content-type'];
  if(multipart&&(typeof type!=='string'||!/^multipart\/form-data\s*;\s*boundary=/i.test(type)))throw new ApiFault(415,{code:'INVALID_CONTENT',message:'Choose a valid delivery photo.'});
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],multipart?'application/json':type);
  return {...this.read(req),csrf:req.headers['x-csrf-token']};
 }
 @Get('types') @Header('Cache-Control','private, no-store') types(@Req() req:Request,@Query() q:unknown){return this.reads.types(this.read(req),q);}
 @Post('types') @HttpCode(200) @Header('Cache-Control','private, no-store') createType(@Req() req:Request,@Body() body:unknown){return this.service.saveType(this.write(req),null,body);}
 @Patch('types/:id') @Header('Cache-Control','private, no-store') editType(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.saveType(this.write(req),id,body);}
 @Get('branches') @Header('Cache-Control','private, no-store') branches(@Req() req:Request,@Query() q:unknown){return this.reads.branches(this.read(req),q);}
 @Get('dashboard') @Header('Cache-Control','private, no-store') dashboard(@Req() req:Request,@Query() q:unknown){return this.reads.dashboard(this.read(req),q);}
 @Get('bookings') @Header('Cache-Control','private, no-store') list(@Req() req:Request,@Query() q:unknown){return this.reads.list(this.read(req),q);}
 @Get('bookings/:id') @Header('Cache-Control','private, no-store') detail(@Req() req:Request,@Param('id') id:string){return this.reads.detail(this.read(req),id);}
 @Post('bookings') @HttpCode(200) @Header('Cache-Control','private, no-store') create(@Req() req:Request,@Body() body:unknown){return this.service.create(this.write(req),body);}
 @Patch('bookings/:id') @Header('Cache-Control','private, no-store') edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.edit(this.write(req),id,body);}
 @Post('bookings/:id/dispatch') @HttpCode(200) @Header('Cache-Control','private, no-store') dispatch(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.transition(this.write(req),id,body,'DISPATCHED');}
 @Post('bookings/:id/deliver') @HttpCode(200) @Header('Cache-Control','private, no-store') deliver(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.transition(this.write(req),id,body,'DELIVERED');}
 @Get('bookings/:id/history') @Header('Cache-Control','private, no-store') history(@Req() req:Request,@Param('id') id:string){return this.reads.history(this.read(req),id);}
 @Get('bookings/:id/photo') @Header('Cache-Control','private, no-store') @Header('X-Content-Type-Options','nosniff') async photo(@Req() req:Request,@Param('id') id:string){const photo=await this.photos.current(this.read(req),id);return new StreamableFile(photo.bytes,{type:photo.contentType,length:photo.bytes.length});}
 @Post('photos') @HttpCode(201) @Header('Cache-Control','private, no-store')
 @UseInterceptors(FileInterceptor('image',{limits:{fileSize:5*1024*1024,files:1,fields:1,fieldSize:64,parts:3}}))
 stage(@Req() req:Request,@Body() body:unknown,@UploadedFile() file:{buffer:Buffer;mimetype:string}|undefined){
  const request=this.write(req,true);
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!('branchId' in body)||!file)throw invalid('photo','Choose an assigned branch and a valid photo.');
  return this.photos.stage(request,body.branchId,file.buffer,file.mimetype);
 }
 @Get('operations/:key') @Header('Cache-Control','private, no-store') operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){
  if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==1||!('action' in q))throw invalid('action','Choose the original delivery operation.');
  return this.service.operation(this.read(req),key,q.action);
 }
}
