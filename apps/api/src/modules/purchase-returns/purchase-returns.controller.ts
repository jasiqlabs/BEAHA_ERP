import {Body,Controller,Get,Header,HttpCode,Inject,Param,Post,Query,Req} from '@nestjs/common';
import {IdentityAuthService,browserCookie,id,invalid,requireOrigin} from '../identity/public.ts';
import {lookupPurchaseReturnInvoices,purchaseReturnEligibleDetail,reviewPurchaseReturnEligibility} from './purchase-return-source-service.ts';
import {completePurchaseReturn,purchaseReturnOperationStatus,reviewPurchaseReturnFinancial} from './purchase-return-completion.ts';
import {listPurchaseReturnHistory,purchaseReturnHistoryDetail} from './purchase-return-history.ts';
type Request={headers:Record<string,string|string[]|undefined>};
function fields(raw:unknown,keys:readonly string[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==keys.length||keys.some(k=>!Object.hasOwn(raw,k)))throw invalid('request','Review the purchase return request.');
 return raw as Record<string,unknown>;
}
@Controller('purchase-returns')
export class PurchaseReturnsController{
 constructor(@Inject(IdentityAuthService) private readonly auth:IdentityAuthService){}
 @Get('eligible') @Header('Cache-Control','private, no-store')
 candidates(@Req() req:Request,@Query() raw:unknown){
  const q=fields(raw,['locationId','invoiceSearch']),location=id(q.locationId,'locationId');
  return this.auth.authorize(browserCookie(req.headers),{actions:['purchase_returns.view','purchase_returns.lookup'],interactive:true},async(tx,a)=>({items:await lookupPurchaseReturnInvoices(tx,a,location,q.invoiceSearch)}));
 }
 @Get('eligible/:purchaseRef') @Header('Cache-Control','private, no-store')
 detail(@Req() req:Request,@Param('purchaseRef') purchaseRef:string,@Query() raw:unknown){
  const q=fields(raw,['locationId']),location=id(q.locationId,'locationId'),purchase=id(purchaseRef,'originalPurchaseRef');
  return this.auth.authorize(browserCookie(req.headers),{actions:['purchase_returns.view','purchase_returns.lookup'],interactive:true},(tx,a)=>purchaseReturnEligibleDetail(tx,a,location,purchase));
 }
 @Post('quote') @HttpCode(200) @Header('Cache-Control','private, no-store')
 quote(@Req() req:Request,@Body() raw:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  const q=fields(raw,['locationId','originalPurchaseRef','lines','reason','settlement']),location=id(q.locationId,'locationId'),purchase=id(q.originalPurchaseRef,'originalPurchaseRef');
  return this.auth.authorize(browserCookie(req.headers),{actions:['purchase_returns.view','purchase_returns.lookup','purchase_returns.quote','purchases.cost_view'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>reviewPurchaseReturnEligibility(tx,a,location,purchase,q.lines,q.reason,q.settlement,reviewPurchaseReturnFinancial));
 }
 @Post('complete') @HttpCode(200) @Header('Cache-Control','private, no-store')
 complete(@Req() req:Request,@Body() raw:unknown){
  requireOrigin(req.headers.origin,this.auth.origin,req.headers['sec-fetch-site'],req.headers['content-type']);
  return this.auth.authorize(browserCookie(req.headers),{actions:['purchase_returns.view','purchase_returns.lookup','purchase_returns.quote','purchase_returns.complete','purchases.cost_view'],mutation:true,csrf:req.headers['x-csrf-token']},(tx,a)=>completePurchaseReturn(tx,a,raw));
 }
 @Get('operations/:key') @Header('Cache-Control','private, no-store')
 operation(@Req() req:Request,@Param('key') key:string,@Query() raw:unknown){
  const q=fields(raw,['action']);if(q.action!=='purchase_returns.complete')throw invalid('action','Choose the original purchase return operation.');
  return this.auth.authorize(browserCookie(req.headers),{actions:['purchase_returns.view','purchase_returns.lookup','purchase_returns.quote','purchase_returns.complete','purchases.cost_view'],interactive:true},(tx,a)=>purchaseReturnOperationStatus(tx,a,key));
 }
 @Get() @Header('Cache-Control','private, no-store')
 history(@Req() req:Request,@Query() raw:unknown){
  return this.auth.authorize(browserCookie(req.headers),{actions:['purchase_returns.view','purchase_returns.history'],interactive:true},(tx,a)=>listPurchaseReturnHistory(tx,a,raw));
 }
 @Get(':returnRef/history/detail') @Header('Cache-Control','private, no-store')
 historyDetail(@Req() req:Request,@Param('returnRef') ref:string){
  return this.auth.authorize(browserCookie(req.headers),{actions:['purchase_returns.view','purchase_returns.history'],interactive:true},(tx,a)=>purchaseReturnHistoryDetail(tx,a,ref));
 }
}
