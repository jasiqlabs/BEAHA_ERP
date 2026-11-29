import {Body,Controller,Get,Header,HttpCode,Inject,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,requireOrigin} from '../identity/public.ts';
import {FinanceCashierService} from './finance-cashier-service.ts';
import {cashierDirectoryResponse,cashierLookupResponse,cashierReviewResponse} from './finance-cashier-http.ts';
type Request={headers:Record<string,string|string[]|undefined>};
/** Nonproduction review-only candidate. No activation or sale posting route. */
@Controller('finance-do/cashier')
export class FinanceCashierController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService,@Inject(FinanceCashierService) private readonly service:FinanceCashierService){}
 @Get('providers') @Header('Cache-Control','private, no-store')
 async providers(@Req() req:Request,@Query() query:unknown){return cashierDirectoryResponse(await this.service.listEligible({token:browserCookie(req.headers)},query));}
 @Post('complete') @HttpCode(200) @Header('Cache-Control','private, no-store')
 async complete(@Req() req:Request,@Body() body:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return this.service.complete({token:browserCookie(req.headers),csrf:req.headers['x-csrf-token']},body);
 }
 @Post('review') @HttpCode(200) @Header('Cache-Control','private, no-store')
 async review(@Req() req:Request,@Body() body:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return cashierReviewResponse(await this.service.prepareReview({token:browserCookie(req.headers),csrf:req.headers['x-csrf-token']},body));
 }
 @Post('lookup') @HttpCode(200) @Header('Cache-Control','private, no-store')
 async lookup(@Req() req:Request,@Body() body:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return cashierLookupResponse(await this.service.lookup({token:browserCookie(req.headers),csrf:req.headers['x-csrf-token']},body));
 }
}
