import {Body,Controller,Get,Header,HttpCode,Inject,Param,Post,Query,Req,StreamableFile,UploadedFile,UseInterceptors} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {IdentityAuthService,browserCookie,requireOrigin,invalid} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {InventoryInwardService,INWARD} from './inventory-inward-service.ts';
import {InventoryOutwardService,OUTWARD} from './inventory-outward-service.ts';
import {InventoryReadService} from './inventory-read-service.ts';
import {InventorySerialService,PHOTO_EDIT} from './inventory-serial-service.ts';
import {InventoryPhotoService} from './inventory-photo-service.ts';
type Req={headers:Record<string,string|string[]|undefined>};
type ImageUpload={buffer:Buffer;mimetype:string};
@Controller('inventory')
export class InventoryController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(InventoryInwardService) private readonly inwardService:InventoryInwardService,@Inject(InventoryReadService) private readonly reads:InventoryReadService,@Inject(InventoryPhotoService) private readonly photos:InventoryPhotoService,@Inject(InventoryOutwardService) private readonly outwardService:InventoryOutwardService,@Inject(InventorySerialService) private readonly serials:InventorySerialService){}
 private read(req:Req){return {token:browserCookie(req.headers)};}
 private write(req:Req,multipart=false){
  const type=req.headers['content-type'];
  if(multipart&&(typeof type!=='string'||!/^multipart\/form-data\s*;\s*boundary=/i.test(type)))throw new ApiFault(415,{code:'INVALID_CONTENT',message:'Choose a valid inventory photo.'});
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],multipart?'application/json':type);
  return {...this.read(req),csrf:req.headers['x-csrf-token']};
 }
 @Get('stock') @Header('Cache-Control','private, no-store')
 stock(@Req() req:Req,@Query() q:unknown){return this.reads.stock(this.read(req),q);}
 @Get('stock/:skuId') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Req,@Param('skuId') sku:string,@Query() q:unknown){return this.reads.detail(this.read(req),sku,q);}
 @Get('movements') @Header('Cache-Control','private, no-store')
 movements(@Req() req:Req,@Query() q:unknown){return this.reads.movements(this.read(req),q);}
 @Get('inward') @Header('Cache-Control','private, no-store')
 options(@Req() req:Req,@Query() q:unknown){return this.reads.inwardOptions(this.read(req),q);}
 @Post('inward') @HttpCode(200) @Header('Cache-Control','private, no-store')
 inward(@Req() req:Req,@Body() body:unknown){return this.inwardService.inward(this.write(req),body);}
 @Get('outward') @Header('Cache-Control','private, no-store')
 outwardOptions(@Req() req:Req,@Query() q:unknown){return this.reads.outwardOptions(this.read(req),q);}
 @Get('outward/units') @Header('Cache-Control','private, no-store')
 outwardUnits(@Req() req:Req,@Query() q:unknown){return this.reads.outwardUnits(this.read(req),q);}
 @Post('outward') @HttpCode(200) @Header('Cache-Control','private, no-store')
 outward(@Req() req:Req,@Body() body:unknown){return this.outwardService.outward(this.write(req),body);}
 @Get('serials') @Header('Cache-Control','private, no-store')
 serialList(@Req() req:Req,@Query() q:unknown){return this.serials.list(this.read(req),q);}
 @Get('serials/:id') @Header('Cache-Control','private, no-store')
 serialDetail(@Req() req:Req,@Param('id') id:string,@Query() q:unknown){return this.serials.detail(this.read(req),id,q);}
 @Get('serials/:id/photo') @Header('Cache-Control','private, no-store') @Header('X-Content-Type-Options','nosniff')
 async serialPhoto(@Req() req:Req,@Param('id') id:string,@Query() q:unknown){const p=await this.serials.photo(this.read(req),id,q);return new StreamableFile(p.bytes,{type:p.contentType});}
 @Post('serials/:id/photo') @HttpCode(200) @Header('Cache-Control','private, no-store')
 replacePhoto(@Req() req:Req,@Param('id') id:string,@Query() q:unknown,@Body() body:unknown){return this.serials.replace(this.write(req),id,q,body);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Req,@Param('key') key:string,@Query() q:unknown){
  if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==1||!('action' in q)||(q.action!==INWARD&&q.action!==OUTWARD&&q.action!==PHOTO_EDIT))throw invalid('action','Choose the original stock operation.');
  return q.action===INWARD?this.inwardService.operationStatus(this.read(req),key):q.action===OUTWARD?this.outwardService.operationStatus(this.read(req),key):this.serials.operation(this.read(req),key);
 }
 @Post('photos') @HttpCode(201) @Header('Cache-Control','private, no-store')
 @UseInterceptors(FileInterceptor('image',{limits:{fileSize:5*1024*1024,files:1,fields:1,fieldSize:64,parts:3}}))
 stage(@Req() req:Req,@Body() body:unknown,@UploadedFile() file:ImageUpload|undefined){
  const request=this.write(req,true);
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!('locationId' in body)||!file)throw invalid('photo','Choose an assigned location and a valid photo.');
  return this.photos.stage(request,body.locationId,file.buffer,file.mimetype);
 }
}
