import {Body,Controller,Get,Header,HttpCode,Inject,Param,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,id,invalid,requireOrigin,requireAdminKeys} from '../identity/public.ts';
import {lookupReturnInvoices,returnEligibleDetail,reviewReturnEligibility} from './return-source-service.ts';
import {createReturnFinancialResolver} from './return-verified-authority.ts';
import {completeReturnCandidate,returnOperationStatus} from './return-completion.ts';
import {verifyReturnPosting} from './return-posting-authority.ts';
import {listReturnHistory,returnHistoryDetail} from './return-history.ts';
type Request={headers:Record<string,string|string[]|undefined>};
function fields(raw:unknown,keys:readonly string[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==keys.length||keys.some(k=>!Object.hasOwn(raw,k)))throw invalid('request','Review the return request.');
 return raw as Record<string,unknown>;
}
@Controller('sales-returns')
export class SalesReturnsController{
 private readonly resolveFinancial=createReturnFinancialResolver(()=>requireAdminKeys(process.env).operation);
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService){}
 @Get('eligible') @Header('Cache-Control','private, no-store')
 candidates(@Req() req:Request,@Query() raw:unknown){
  const q=fields(raw,['branchId','invoiceSearch']),branch=id(q.branchId,'branchId');
  return this.auth.authorize(browserCookie(req.headers),{actions:['sales_returns.view','sales_returns.lookup'],interactive:true},async(tx,a)=>({items:await lookupReturnInvoices(tx,a,branch,q.invoiceSearch)}));
 }
 @Get('eligible/:saleRef') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('saleRef') saleRef:string,@Query() raw:unknown){
  const q=fields(raw,['branchId']),branch=id(q.branchId,'branchId'),sale=id(saleRef,'originalSaleRef');
  return this.auth.authorize(browserCookie(req.headers),{actions:['sales_returns.view','sales_returns.lookup'],interactive:true},(tx,a)=>returnEligibleDetail(tx,a,branch,sale));
 }
 @Post('quote') @HttpCode(200) @Header('Cache-Control','private, no-store')
 quote(@Req() req:Request,@Body() raw:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  const q=fields(raw,['branchId','originalSaleRef','lines','reason','settlement']),branch=id(q.branchId,'branchId'),sale=id(q.originalSaleRef,'originalSaleRef');
  return this.auth.authorize(browserCookie(req.headers),{actions:['sales_returns.view','sales_returns.lookup','sales_returns.quote'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>reviewReturnEligibility(tx,a,branch,sale,q.lines,q.reason,q.settlement,this.resolveFinancial));
 }
 @Post('complete') @HttpCode(200) @Header('Cache-Control','private, no-store')
 complete(@Req() req:Request,@Body() raw:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return this.auth.authorize(browserCookie(req.headers),{actions:['sales_returns.view','sales_returns.lookup','sales_returns.quote','sales_returns.complete'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>completeReturnCandidate(tx,a,raw,this.resolveFinancial,verifyReturnPosting));
 }
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() raw:unknown){
  const q=fields(raw,['action']);if(q.action!=='sales_returns.complete')throw invalid('action','Choose the original return operation.');
  return this.auth.authorize(browserCookie(req.headers),{actions:['sales_returns.view','sales_returns.lookup','sales_returns.quote','sales_returns.complete'],interactive:true},(tx,a)=>returnOperationStatus(tx,a,key));
 }
 @Get() @Header('Cache-Control','private, no-store')
 history(@Req() req:Request,@Query() raw:unknown){
  return this.auth.authorize(browserCookie(req.headers),{actions:['sales_returns.view','sales_returns.history'],interactive:true},(tx,a)=>listReturnHistory(tx,a,raw));
 }
 @Get(':returnRef') @Header('Cache-Control','private, no-store')
 historyDetail(@Req() req:Request,@Param('returnRef') ref:string){
  return this.auth.authorize(browserCookie(req.headers),{actions:['sales_returns.view','sales_returns.history'],interactive:true},(tx,a)=>returnHistoryDetail(tx,a,ref));
 }
}
