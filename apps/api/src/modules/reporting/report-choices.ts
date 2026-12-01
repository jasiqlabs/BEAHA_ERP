import type {Knex} from 'knex';
import {denied,invalid,prefixPattern,id} from '../identity/public.ts';
import {authorizedReportLocations} from '../locations/public.ts';
import {saleReportChoices} from '../sales/public.ts';
import {financeDoReportChoices} from '../finance-do/public.ts';
import {purchaseReportChoices} from '../purchases/public.ts';
import {saleReturnReportChoices} from '../sales-returns/public.ts';
import {purchaseReturnReportChoices} from '../purchase-returns/public.ts';
import {estimateReportChoices} from '../estimates/public.ts';
import {inventoryReportChoices} from '../inventory/public.ts';
import {transferReportChoices} from '../stock-transfers/public.ts';
import {walletReportChoices} from '../wallet/public.ts';
import {deliveryReportChoices} from '../delivery/public.ts';
import {leadReportChoices} from '../leads/public.ts';
import {complaintReportChoices} from '../complaints/public.ts';
import {attendanceReportChoices} from '../attendance/public.ts';
import {reportSkuChoiceNames} from '../products/public.ts';
import {walletReportChoiceNames} from '../customers/public.ts';
import {REPORTS,reportAction} from './report-policy.ts';
import type {ReportKey} from './report-policy.ts';
import type {ReportRead} from './scoped-report-reader.ts';
const named=['customerId','supplierId','skuId','employeeId','deliveryType'];
export function reportChoiceInput(key:ReportKey,raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw invalid('request','Choose a report filter.');
 const q=raw as Record<string,unknown>;
 if(Object.keys(q).some(k=>!['field','search','locationIds','from','to'].includes(k)))throw invalid('request','Choose a valid report filter.');
 if(typeof q.field!=='string'||!named.includes(q.field)||!(REPORTS[key].dimensions as readonly string[]).includes(q.field))throw denied();
 const search=q.search===undefined?'':q.search;if(typeof search!=='string'||[...search].length>120||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(search))throw invalid('search','Enter a valid search term.');
 const filter={...(q.locationIds!==undefined?{locationIds:q.locationIds}:{}),...(q.from!==undefined?{from:q.from}:{}),...(q.to!==undefined?{to:q.to}:{}),limit:'50'};
 return {field:q.field,search:search.trim(),filter};
}
export function choiceReader(key:ReportKey,field:string,search:string,financeReceivingApproved=false):ReportRead{return async(tx,a,refs,input)=>{
 const range={from:input.from??'',to:input.to??''},scope=await authorizedReportLocations(tx,a,reportAction(key)),chosen=new Set(refs),branches=scope.locations.filter(l=>l.type==='BRANCH'&&chosen.has(l.id)).map(l=>l.id);
 const sources:Knex.QueryBuilder[]=[];
 const add=(v:{query:Knex.QueryBuilder})=>sources.push(v.query);
 switch(key){
 case 'FINANCE_DO':if(field!=='customerId')throw denied();add(await financeDoReportChoices(tx,a,branches,range,financeReceivingApproved));break;
 case 'SALES':case 'CUSTOMER_SALES':add(await saleReportChoices(tx,a,key,field,branches,range));break;
 case 'PURCHASE':case 'SUPPLIER_PURCHASE':add(await purchaseReportChoices(tx,a,key,field,refs,range));break;
 case 'SALES_RETURN':add(await saleReturnReportChoices(tx,a,key,field,branches,range));break;
 case 'PURCHASE_RETURN':add(await purchaseReturnReportChoices(tx,a,key,field,refs,range));break;
 case 'PAYMENT_MODE':if(field==='customerId')add(await saleReportChoices(tx,a,key,field,branches,range));else if(field==='supplierId')add(await purchaseReportChoices(tx,a,key,field,refs,range));else throw denied();break;
 case 'GST':case 'NON_GST':
  if(field==='customerId'||field==='skuId'){add(await saleReportChoices(tx,a,key,field,branches,range));add(await saleReturnReportChoices(tx,a,key,field,branches,range));}
  if(field==='supplierId'||field==='skuId'){add(await purchaseReportChoices(tx,a,key,field,refs,range));add(await purchaseReturnReportChoices(tx,a,key,field,refs,range));}break;
 case 'ESTIMATE':add(await estimateReportChoices(tx,a,key,field,branches,range));break;
 case 'DELIVERY':add(await deliveryReportChoices(tx,a,key,field,branches,range));break;
 case 'LEADS':add(await leadReportChoices(tx,a,key,field,branches,range));break;
 case 'COMPLAINTS':add(await complaintReportChoices(tx,a,key,field,branches,range));break;
 case 'ATTENDANCE':add(await attendanceReportChoices(tx,a,key,field,refs,range));break;
 case 'WALLET':add(await walletReportChoices(tx,a,key,field,branches,range));break;
 case 'PRODUCT_INVENTORY':case 'BRANCH_STOCK':case 'WAREHOUSE_STOCK':add(await inventoryReportChoices(tx,a,key,field,refs));break;
 case 'STOCK_TRANSFER':add(await transferReportChoices(tx,a,key,field,refs,range));break;
 default:throw denied();
 }
 if(!sources.length)throw denied();
 const union=sources.length===1?sources[0]!:tx.queryBuilder().unionAll(sources,true);
 const ids=tx.from(union.clone().as('f')).whereNotNull('f.id').select('f.id');
 const labels=field==='skuId'?reportSkuChoiceNames(tx,a,reportAction(key),ids):key==='WALLET'?walletReportChoiceNames(tx,a,ids):union;
 const q=tx.from(labels.as('n')).whereNotNull('n.id').whereNotNull('n.label').whereRaw("length(btrim(n.label))>0");
 if(search)q.whereRaw("lower(n.label) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 const grouped=q.groupBy('n.id').select('n.id',tx.raw('min(n.label) AS label'));
 const rows=await tx.from(grouped.as('g')).select('g.id','g.label').orderBy('g.label').orderBy('g.id').limit(51) as {id:string;label:string}[];
 const safe=rows.slice(0,50).map(r=>{if(typeof r.label!=='string'||r.label.length>1000||/[\u0000-\u001f\u007f-\u009f]/u.test(r.label))throw new Error('Report choice label invariant');return {id:id(r.id),label:r.label};});
 return {rows:safe,totals:{total:String(rows.length)},amountMeaning:rows.length>50?'MORE_OPTIONS':null};
};}
