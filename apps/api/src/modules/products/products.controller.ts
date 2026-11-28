import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Put,Query,Req,StreamableFile} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin,invalid} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {ProductCatalogService} from './product-catalog-service.ts';
import {ProductPricingService} from './product-pricing-service.ts';
import {RATE_ACTION as A} from './product-pricing-policy.ts';
import {ProductMasterService} from './product-master-service.ts';
import {ProductImageService,PI} from './product-image-service.ts';
type Request={headers:Record<string,string|string[]|undefined>};
function read(req:Request){return {token:browserCookie(req.headers)};}
function write(req:Request,auth:IdentityAuthService,raw=false){
 const type=req.headers['content-type'];
 if(raw&&type!=='image/jpeg'&&type!=='image/png')throw new ApiFault(415,{code:'INVALID_CONTENT',message:'Select a valid JPEG or PNG product image.'});
 requireOrigin(req.headers.origin,auth.origin,req.headers['sec-fetch-site'],raw?'application/json':type);
 return {...read(req),csrf:req.headers['x-csrf-token']};
}
@Controller('product-masters')
export class ProductMastersController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(ProductMasterService) private readonly service:ProductMasterService){}
 @Get(':kind') @Header('Cache-Control','no-store')
 list(@Req() req:Request,@Param('kind') kind:string,@Query() query:unknown){return this.service.listMasters(read(req),kind,query);}
 @Post(':kind') @HttpCode(200) @Header('Cache-Control','no-store')
 create(@Req() req:Request,@Param('kind') kind:string,@Body() body:unknown){return this.service.createMaster(write(req,this.auth),kind,body);}
 @Patch(':kind/:id') @Header('Cache-Control','no-store')
 patch(@Req() req:Request,@Param('kind') kind:string,@Param('id') target:string,@Body() body:unknown){return this.service.patchMaster(write(req,this.auth),kind,target,body);}
}
@Controller('products')
export class ProductsController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(ProductMasterService) private readonly service:ProductMasterService,@Inject(ProductImageService) private readonly images:ProductImageService,@Inject(ProductPricingService) private readonly pricing:ProductPricingService){}
 @Get() @Header('Cache-Control','no-store')
 list(@Req() req:Request,@Query() query:unknown){return this.service.listFamilies(read(req),query);}
 @Post() @HttpCode(200) @Header('Cache-Control','no-store')
 create(@Req() req:Request,@Body() body:unknown){return this.service.createFamily(write(req,this.auth),body);}
 @Get('operations/:key') @Header('Cache-Control','no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() query:unknown){
  if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).length!==1||!Object.hasOwn(query,'action'))throw invalid('action','Choose a valid product action.');
  const action=(query as {action:unknown}).action;
  return action===PI.upload?this.images.operation(read(req),key):[A.edit,A.minimum,A.costEdit,A.taxManage].some(k=>k===action)?this.pricing.operation(read(req),key,action):this.service.operationStatus(read(req),key,action);
 }
 @Post('images') @HttpCode(201) @Header('Cache-Control','no-store')
 stage(@Req() req:Request,@Body() body:unknown){return this.images.stage(write(req,this.auth,true),body,req.headers['content-type']);}
 @Get('skus/:skuId/images') @Header('Cache-Control','no-store')
 imageList(@Req() req:Request,@Param('skuId') sku:string){return this.images.list(read(req),sku);}
 @Put('skus/:skuId/images') @HttpCode(200) @Header('Cache-Control','no-store')
 link(@Req() req:Request,@Param('skuId') sku:string,@Body() body:unknown){return this.images.link(write(req,this.auth),sku,body);}
 @Get('skus/:skuId/images/:imageId') @Header('Cache-Control','private, no-store, max-age=0') @Header('Cross-Origin-Resource-Policy','same-origin') @Header('X-Content-Type-Options','nosniff')
 async image(@Req() req:Request,@Param('skuId') sku:string,@Param('imageId') imageId:string){const image=await this.images.image(read(req),sku,imageId);return new StreamableFile(image.bytes,{type:image.contentType,disposition:'inline',length:image.bytes.length});}
 @Get('skus/:skuId/rates') @Header('Cache-Control','no-store')
 rate(@Req() req:Request,@Param('skuId') sku:string){return this.pricing.rate(read(req),sku);}
 @Put('skus/:skuId/rates') @HttpCode(200) @Header('Cache-Control','no-store')
 patchRate(@Req() req:Request,@Param('skuId') sku:string,@Body() body:unknown){return this.pricing.patchRate(write(req,this.auth),sku,body);}
 @Get(':id') @Header('Cache-Control','no-store')
 detail(@Req() req:Request,@Param('id') family:string){return this.service.familyDetail(read(req),family);}
 @Patch(':id') @Header('Cache-Control','no-store')
 patch(@Req() req:Request,@Param('id') family:string,@Body() body:unknown){return this.service.patchFamily(write(req,this.auth),family,body);}
 @Post(':id/status') @HttpCode(200) @Header('Cache-Control','no-store')
 status(@Req() req:Request,@Param('id') family:string,@Body() body:unknown){return this.service.familyStatus(write(req,this.auth),family,body);}
 @Get(':id/skus') @Header('Cache-Control','no-store')
 skus(@Req() req:Request,@Param('id') family:string,@Query() query:unknown){return this.service.listSkus(read(req),family,query);}
 @Post(':id/skus') @HttpCode(200) @Header('Cache-Control','no-store')
 createSku(@Req() req:Request,@Param('id') family:string,@Body() body:unknown){return this.service.createSku(write(req,this.auth),family,body);}
 @Get(':id/skus/:skuId') @Header('Cache-Control','no-store')
 sku(@Req() req:Request,@Param('id') family:string,@Param('skuId') sku:string){return this.service.skuDetail(read(req),family,sku);}
 @Patch(':id/skus/:skuId') @Header('Cache-Control','no-store')
 patchSku(@Req() req:Request,@Param('id') family:string,@Param('skuId') sku:string,@Body() body:unknown){return this.service.patchSku(write(req,this.auth),family,sku,body);}
 @Post(':id/skus/:skuId/status') @HttpCode(200) @Header('Cache-Control','no-store')
 statusSku(@Req() req:Request,@Param('id') family:string,@Param('skuId') sku:string,@Body() body:unknown){return this.service.skuStatus(write(req,this.auth),family,sku,body);}
}

@Controller('tax-policies')
export class ProductTaxController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(ProductPricingService) private readonly service:ProductPricingService){}
 @Get() @Header('Cache-Control','no-store')
 list(@Req() req:Request,@Query() query:unknown){return this.service.taxes(read(req),query);}
 @Post() @HttpCode(200) @Header('Cache-Control','no-store')
 create(@Req() req:Request,@Body() body:unknown){return this.service.createTax(write(req,this.auth),body);}
 @Get(':id') @Header('Cache-Control','no-store')
 detail(@Req() req:Request,@Param('id') id:string){return this.service.tax(read(req),id);}
 @Patch(':id') @Header('Cache-Control','no-store')
 patch(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.patchTax(write(req,this.auth),id,body);}
}

@Controller('catalog')
export class ProductCatalogController{
 constructor(@Inject(ProductCatalogService) private readonly service:ProductCatalogService){}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() query:unknown){return this.service.list(read(req),query);}
 @Get(':skuId') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('skuId') skuId:string,@Query() query:unknown){return this.service.detail(read(req),skuId,query);}
}
