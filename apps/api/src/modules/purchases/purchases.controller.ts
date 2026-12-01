import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {PurchaseDraftService} from './purchase-draft-service.ts';
import {PurchaseCompletionService} from './purchase-completion-service.ts';
import {PurchaseDraftRead} from './purchase-draft-read.ts';
type Request={headers:Record<string,string|string[]|undefined>};
const read=(req:Request)=>({token:browserCookie(req.headers)});
function write(req:Request,auth:IdentityAuthService){
 requireOrigin(req.headers.origin,auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
 return {...read(req),csrf:req.headers['x-csrf-token']};
}
@Controller('suppliers')
export class SupplierController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(PurchaseDraftService) private readonly service:PurchaseDraftService,@Inject(PurchaseDraftRead) private readonly reader:PurchaseDraftRead){}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.reader.suppliers(read(req),q);}
 @Get('options') @Header('Cache-Control','private, no-store')
 options(@Req() req:Request,@Query() q:unknown){return this.reader.suppliers(read(req),q,true);}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
 create(@Req() req:Request,@Body() body:unknown){return this.service.createSupplier(write(req,this.auth),body);}
 @Get(':id') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.reader.supplier(read(req),id,q);}
 @Patch(':id') @Header('Cache-Control','private, no-store')
 edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.editSupplier(write(req,this.auth),id,body);}
 @Post(':id/status') @HttpCode(200) @Header('Cache-Control','private, no-store')
 status(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.supplierStatus(write(req,this.auth),id,body);}
}
@Controller('purchases')
export class PurchaseController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(PurchaseDraftService) private readonly service:PurchaseDraftService,@Inject(PurchaseDraftRead) private readonly reader:PurchaseDraftRead,@Inject(PurchaseCompletionService) private readonly completion:PurchaseCompletionService){}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.reader.list(read(req),q);}
 @Get('location-options') @Header('Cache-Control','private, no-store')
 locations(@Req() req:Request,@Query() q:unknown){return this.reader.locations(read(req),q);}
 @Get('supplier-options') @Header('Cache-Control','private, no-store')
 historySuppliers(@Req() req:Request,@Query() q:unknown){return this.reader.historySuppliers(read(req),q);}
 @Get(':id/history') @Header('Cache-Control','private, no-store')
 history(@Req() req:Request,@Param('id') id:string,@Query() q:unknown){return this.reader.history(read(req),id,q);}
 @Get('legal-options') @Header('Cache-Control','private, no-store')
 legalOptions(@Req() req:Request,@Query() q:unknown){return this.reader.legalOptions(read(req),q);}
 @Get('product-options') @Header('Cache-Control','private, no-store')
 products(@Req() req:Request,@Query() q:unknown){return this.reader.products(read(req),q);}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
 create(@Req() req:Request,@Body() body:unknown){return this.service.createDraft(write(req,this.auth),body);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() q:unknown){return this.service.operationStatus(read(req),key,q);}
 @Post(':id/quote') @HttpCode(200) @Header('Cache-Control','private, no-store')
 quote(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.completion.quote(write(req,this.auth),id,body);}
 @Post(':id/complete') @HttpCode(200) @Header('Cache-Control','private, no-store')
 complete(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.completion.complete(write(req,this.auth),id,body);}
 @Get(':id') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('id') id:string){return this.reader.detail(read(req),id);}
 @Patch(':id') @Header('Cache-Control','private, no-store')
 edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.service.editDraft(write(req,this.auth),id,body);}
}
