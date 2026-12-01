import {invalid,denied} from '../identity/public.ts';
import {authorizedReportLocations} from '../locations/public.ts';
import {saleTaxReport} from '../sales/public.ts';
import {purchaseTaxReport} from '../purchases/public.ts';
import {saleReturnTaxReport} from '../sales-returns/public.ts';
import {purchaseReturnTaxReport} from '../purchase-returns/public.ts';
import type {TaxClass} from '../../platform/tax-report-page.ts';
import type {ReportRead} from './scoped-report-reader.ts';
const categories=[
 {key:'SALE',direction:'SALE',read:saleTaxReport},
 {key:'PURCHASE',direction:'PURCHASE',read:purchaseTaxReport},
 {key:'SALES_RETURN',direction:'SALE',read:saleReturnTaxReport},
 {key:'PURCHASE_RETURN',direction:'PURCHASE',read:purchaseReturnTaxReport}
] as const;
/** Separate category totals, line sums before rounding, no statutory net or filing calculation. */
export function taxReport(classification:TaxClass):ReportRead{return async(tx,a,refs,input,anchor)=>{
 const {from,to,dimensions,limit}=input;if(!from||!to)throw denied();
 const {direction,category,customerId,supplierId,skuId}=dimensions;
 if(direction&&direction!=='SALE'&&direction!=='PURCHASE')throw invalid('direction','Choose sales or purchases.');
 if(category&&!categories.some(c=>c.key===category))throw invalid('category','Choose a valid document category.');
 if(customerId&&supplierId||customerId&&direction==='PURCHASE'||supplierId&&direction==='SALE')throw invalid('direction','Choose matching document direction and party.');
 const selected=categories.filter(c=>(!category||c.key===category)&&(!direction||c.direction===direction)&&(!customerId||c.direction==='SALE')&&(!supplierId||c.direction==='PURCHASE'));
 if(!selected.length)throw invalid('category','Choose a matching category and party.');
 const scope=await authorizedReportLocations(tx,a,classification==='GST'?'reports.gst.view':'reports.non_gst.view'),requested=new Set(refs),branches=scope.locations.filter(l=>l.type==='BRANCH'&&requested.has(l.id)).map(l=>l.id);
 const marker=anchor?.[0].split('|'),index=marker?selected.findIndex(c=>c.key===marker[0]):0;
 if(marker&&(marker.length!==2||index<0))throw invalid('cursor','Refresh the report to continue.');
 const totals:Record<string,string>={total:'0'},rows:(Awaited<ReturnType<typeof saleTaxReport>>['rows'][number]&{category:string;direction:string;classification:TaxClass})[]=[];
 let more=false;
 for(let i=0;i<selected.length;i++){
  const c=selected[i],sale=c.direction==='SALE',result=await c.read(tx,a,classification,sale?branches:refs,{from,to,partyId:sale?customerId:supplierId,skuId},limit,i===index&&marker?[marker[1],anchor![1]]:undefined);
  totals.total=(BigInt(totals.total)+BigInt(result.totals.total)).toString();
  for(const [key,value] of Object.entries(result.totals))totals[c.key+'_'+key]=value;
  if(i<index)continue;
  const available=limit-rows.length;
  rows.push(...result.rows.slice(0,available).map(r=>({...r,category:c.key,direction:c.direction,classification})));
  if(result.more||result.rows.length>available)more=true;
 }
 const last=rows.at(-1);
 return {rows,totals,amountMeaning:'CLASSIFIED_LINE_SUBTOTAL_BEFORE_DOCUMENT_ROUNDING',nextAnchor:more&&last?[last.category+'|'+last.date,last.id]:undefined};
};}
