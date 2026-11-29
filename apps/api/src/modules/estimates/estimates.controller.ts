import {Body,Controller,Get,Header,HttpCode,Inject,Param,Patch,Post,Query,Req,Res,StreamableFile} from '@nestjs/common';
import {IdentityAuthService,browserCookie,invalid,requireOrigin} from '../identity/public.ts';
import type {EstimateCustomerLookup} from '../customers/public.ts';
import {EstimateSaveService} from './estimate-save-service.ts';
import {EstimateConversionService} from './estimate-conversion-service.ts';
import {EstimateReadStore} from './estimate-read-store.ts';
import {EstimateLookup,estimateLookupAction} from './estimate-lookup.ts';
export const ESTIMATE_CUSTOMER_LOOKUP=Symbol('ESTIMATE_CUSTOMER_LOOKUP');
type Request={headers:Record<string,string|string[]|undefined>;ip?:string;socket:{remoteAddress?:string}};
type JsonResponse={status:(code:number)=>JsonResponse;json:(value:unknown)=>unknown};
function queryFields(raw:unknown,fields:readonly string[]){if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==fields.length||fields.some(k=>!Object.hasOwn(raw,k)))throw invalid('request','Review the estimate request.');return raw as Record<string,unknown>;}
@Controller('estimates')
export class EstimatesController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(EstimateSaveService) private readonly saves:EstimateSaveService,@Inject(EstimateReadStore) private readonly reads:EstimateReadStore,@Inject(EstimateConversionService) private readonly conversions:EstimateConversionService,@Inject(EstimateLookup) private readonly lookup:EstimateLookup,@Inject(ESTIMATE_CUSTOMER_LOOKUP) private readonly customers:EstimateCustomerLookup){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 private write(req:Request){requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);return {...this.read(req),csrf:req.headers['x-csrf-token']};}
 @Get('products/search') @Header('Cache-Control','private, no-store')
 products(@Req() req:Request,@Query() q:unknown){return this.lookup.products(this.read(req),q);}
 @Get('discount-options') @Header('Cache-Control','private, no-store')
 discounts(@Req() req:Request,@Query() q:unknown){return this.lookup.discounts(this.read(req),q);}
 @Get('customer-lookup') @Header('Cache-Control','private, no-store')
 async customer(@Req() req:Request,@Query() raw:unknown,@Res() res:JsonResponse){const q=queryFields(raw,['branchId','mobile','action']);const result=await this.customers.lookupForEstimate(this.read(req),{locationId:q.branchId,mobile:q.mobile},req.ip??req.socket.remoteAddress,estimateLookupAction(q.action));res.status(200).json(result);}
 @Post('quote') @HttpCode(200) @Header('Cache-Control','private, no-store')
 quote(@Req() req:Request,@Query() raw:unknown,@Body() body:unknown){return this.saves.quote(this.write(req),body,estimateLookupAction(queryFields(raw,['action']).action));}
 @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
 create(@Req() req:Request,@Body() body:unknown){return this.saves.create(this.write(req),body);}
 @Patch(':id') @HttpCode(200) @Header('Cache-Control','private, no-store')
 edit(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.saves.edit(this.write(req),id,body);}
 @Post(':id/convert') @HttpCode(200) @Header('Cache-Control','private, no-store')
 convert(@Req() req:Request,@Param('id') id:string,@Body() body:unknown){return this.conversions.convert(this.write(req),id,body);}
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() raw:unknown){const action=queryFields(raw,['action']).action;return action==='estimates.convert'?this.conversions.status(this.read(req),key):this.saves.operation(this.read(req),key,estimateLookupAction(action));}
 @Get() @Header('Cache-Control','private, no-store')
 list(@Req() req:Request,@Query() q:unknown){return this.reads.list(this.read(req),q);}
 @Get(':id/pdf') @Header('Cache-Control','private, no-store') @Header('X-Content-Type-Options','nosniff')
 async pdf(@Req() req:Request,@Param('id') id:string){return new StreamableFile(await this.reads.print(this.read(req),id),{type:'application/pdf',disposition:'attachment; filename="estimate.pdf"'});}
 @Get(':id') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('id') id:string,@Query() q:Record<string,unknown>){if(Object.keys(q).some(k=>k!=='purpose'))throw invalid('query','Review the estimate view request.');return this.reads.detail(this.read(req),id,q.purpose);}
}
