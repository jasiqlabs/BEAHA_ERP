import {Body,Controller,Get,Header,HttpCode,Inject,Post,Query,Req,Res} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin,invalid} from '../identity/public.ts';
import type {SaleCustomerLookup} from '../customers/public.ts';
import {SalesLookup} from './sales-lookup.ts';
import {SalesQuoteService} from './sales-quote-service.ts';
export const POS_CUSTOMER_LOOKUP=Symbol('POS_CUSTOMER_LOOKUP');
type Request={headers:Record<string,string|string[]|undefined>;ip?:string;socket:{remoteAddress?:string}};
type JsonResponse={status:(code:number)=>JsonResponse;json:(value:unknown)=>unknown};
@Controller('pos')
export class PosController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(SalesLookup) private readonly lookup:SalesLookup,@Inject(SalesQuoteService) private readonly quotes:SalesQuoteService,@Inject(POS_CUSTOMER_LOOKUP) private readonly customers:SaleCustomerLookup){}
 private read(req:Request){return {token:browserCookie(req.headers)};}
 @Get('products/search') @Header('Cache-Control','private, no-store')
 products(@Req() req:Request,@Query() q:unknown){return this.lookup.products(this.read(req),q);}
 @Get('discount-options') @Header('Cache-Control','private, no-store')
 discounts(@Req() req:Request,@Query() q:unknown){return this.lookup.discounts(this.read(req),q);}
 @Get('customer-lookup') @Header('Cache-Control','private, no-store')
 async customer(@Req() req:Request,@Query() q:unknown,@Res() res:JsonResponse){
  if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==2||!('branchId'in q)||!('mobile'in q))throw invalid('request','Choose a branch and enter the customer mobile number.');
  const result=await this.customers.lookupForSale(this.read(req),{locationId:q.branchId,mobile:q.mobile},req.ip??req.socket.remoteAddress);
  res.status(200).json(result);
 }
 @Post('quote') @HttpCode(200) @Header('Cache-Control','private, no-store')
 quote(@Req() req:Request,@Body() body:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return this.quotes.quote({...this.read(req),csrf:req.headers['x-csrf-token']},body);
 }
}
