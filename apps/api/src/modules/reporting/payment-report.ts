import {invalid,denied} from '../identity/public.ts';
import {authorizedReportLocations} from '../locations/public.ts';
import {salePaymentReport} from '../sales/public.ts';
import {purchasePaymentReport} from '../purchases/public.ts';
import type {ReportRead} from './scoped-report-reader.ts';
/** Actual recorded allocation modes, paged by direction then source mode.
 * Customer and supplier selectors cannot silently apply to the other direction. */
export const paymentReport:ReportRead=async(tx,a,refs,input,anchor)=>{
 const {from,to,dimensions,limit}=input;if(!from||!to)throw denied();
 const {direction,customerId,supplierId,mode}=dimensions;
 if(direction!==undefined&&direction!=='SALE'&&direction!=='PURCHASE')throw invalid('direction','Choose sales or purchase payments.');
 if(customerId&&supplierId||customerId&&direction==='PURCHASE'||supplierId&&direction==='SALE')throw invalid('direction','Choose matching payment direction and customer or supplier.');
 const scope=await authorizedReportLocations(tx,a,'reports.payment_mode.view'),selected=new Set(refs),branches=scope.locations.filter(l=>l.type==='BRANCH'&&selected.has(l.id)).map(l=>l.id);
 const includeSale=direction!=='PURCHASE'&&!supplierId,includePurchase=direction!=='SALE'&&!customerId;
 const current=anchor?.[0],kind=current?.startsWith('SALE:')?'SALE':current?.startsWith('PURCHASE:')?'PURCHASE':undefined;
 if(anchor&&!kind)throw invalid('cursor','Refresh the report to continue.');
 const modeAfter=kind?current!.slice(kind.length+1):undefined;
 const sale=includeSale?await salePaymentReport(tx,a,branches,{from,to,mode,customerId},limit,kind==='SALE'?modeAfter:undefined):null;
 const purchase=includePurchase?await purchasePaymentReport(tx,a,refs,{from,to,mode,supplierId},limit,kind==='PURCHASE'?modeAfter:undefined):null;
 const all=[...(kind==='PURCHASE'?[]:sale?.rows??[]),...purchase?.rows??[]],page=all.slice(0,limit),last=page.at(-1);
 const totals:Record<string,string>={total:(BigInt(sale?.totals.total??'0')+BigInt(purchase?.totals.total??'0')).toString()};
 if(sale){totals.saleCount=sale.totals.total;totals.saleAmount=sale.totals.amount;}
 if(purchase){totals.purchaseCount=purchase.totals.total;if(purchase.totals.amount!==undefined)totals.purchaseAmount=purchase.totals.amount;}
 return {rows:page,totals,amountMeaning:'RECORDED_ALLOCATIONS',nextAnchor:all.length>limit&&last?[last.direction+':'+last.mode,last.id]:undefined};
};
