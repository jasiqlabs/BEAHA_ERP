/** Closed report presentation contract. Only declared safe owner DTO fields cross HTTP. */
import type {ReportKey} from './report-policy.ts';
type Kind='TEXT'|'DATE'|'MINOR'|'QTY'|'COUNT'|'STATUS'|'COMPONENTS'|'QUANTITIES';
export type ReportColumn={key:string;label:string;kind:Kind};
const col=(key:string,label:string,kind:Kind='TEXT'):ReportColumn=>({key,label,kind});
const ref=col('reference','Reference'),date=col('date','Date','DATE'),location=col('location','Location'),customer=col('customer','Customer'),supplier=col('supplier','Supplier'),state=col('state','Status','STATUS'),amount=col('amount','Amount','MINOR'),count=col('count','Documents','COUNT'),payable=col('payable','Payable','MINOR'),paid=col('paid','Recorded paid','MINOR'),outstanding=col('outstanding','Outstanding','MINOR'),refund=col('refund','Refund','MINOR'),credit=col('credit','Credit','MINOR');
const stock=[location,col('product','Product'),col('sku','Item code'),col('unit','Base unit'),col('available','Available','QTY'),col('damaged','Retained damaged','QTY'),col('outgoingTransit','Outgoing in transit','QTY')];
const tax=[col('category','Document category','STATUS'),ref,location,col('legalScope','Historical legal scope'),date,col('classification','Tax classification','STATUS'),col('taxable','Taxable amount','MINOR'),col('tax','Tax','MINOR'),amount,col('components','Tax components','COMPONENTS')];
const columns:Record<ReportKey,readonly ReportColumn[]>={
 SALES:[ref,date,location,customer,col('gross','Gross','MINOR'),col('discount','Discount','MINOR'),col('tax','Tax','MINOR'),payable,paid,outstanding],
 CUSTOMER_SALES:[col('label','Customer'),count,amount],
 PURCHASE:[ref,date,location,supplier,payable,paid,outstanding],
 SUPPLIER_PURCHASE:[col('label','Supplier'),count,amount],
 SALES_RETURN:[ref,col('original','Original invoice'),date,location,customer,amount,refund,credit],
 PURCHASE_RETURN:[ref,col('original','Original invoice'),date,location,supplier,amount,refund,credit],
 PRODUCT_INVENTORY:stock,BRANCH_STOCK:stock,WAREHOUSE_STOCK:stock,
 STOCK_TRANSFER:[ref,col('source','Source'),col('destination','Destination'),state,col('createdAt','Created','DATE'),col('dispatchedAt','Dispatched','DATE'),col('receivedAt','Received','DATE'),col('quantities','Products / quantities','QUANTITIES')],
 PAYMENT_MODE:[col('direction','Direction','STATUS'),col('mode','Payment mode'),col('count','Allocations','COUNT'),amount],
 FINANCE_DO:[ref,date,location,customer,col('lender','Lender'),col('doNumber','DO number'),col('rawNetDisbursement','Source net (₹, exact)'),col('invoicePayable','Invoice payable','MINOR'),col('expectedNet','Expected finance allocation','MINOR'),col('customerDue','Customer down payment due','MINOR'),col('actualCustomer','Recorded customer allocation','MINOR'),col('remainingCustomer','Remaining customer due','MINOR'),col('emailStatus','Invoice email status','STATUS')],
 WALLET:[date,location,customer,col('direction','Movement','STATUS'),amount,col('source','Source'),ref],
 GST:tax,NON_GST:tax,
 ESTIMATE:[ref,date,location,customer,state,amount],
 DELIVERY:[ref,date,location,customer,col('deliveryType','Delivery type'),state],
 LEADS:[date,location,customer,col('product','Product interest'),col('assignee','Assigned employee'),col('status','Status','STATUS'),col('followupAt','Follow-up','DATE')],
 COMPLAINTS:[ref,date,location,col('product','Product'),col('brand','Brand'),state],
 ATTENDANCE:[date,location,col('employee','Employee'),col('status','Status','STATUS'),col('markedAt','Clock in','DATE'),col('clockedOutAt','Clock out','DATE')],
 WORKFORCE:[location,col('count','Eligible employees','COUNT')],
 ISSUED_PAYROLL:[location,col('count','Issued payslips','COUNT'),col('gross','Gross','MINOR'),col('deduction','Deductions','MINOR'),col('net','Net payable','MINOR')]
};
const costReports=new Set<ReportKey>(['PURCHASE','SUPPLIER_PURCHASE','PURCHASE_RETURN']);
export function reportColumns(key:ReportKey,actions:readonly string[],sku=false,financeReady=false):ReportColumn[]{
 if(key==='FINANCE_DO'&&(!financeReady||!actions.includes('reports.finance_do.view')))return [];
 const cost=actions.includes('purchases.cost_view');
 return columns[key].filter(c=>!(costReports.has(key)&&!cost&&c.kind==='MINOR')&&!(sku&&['SALES','PURCHASE','SALES_RETURN','PURCHASE_RETURN'].includes(key)&&['gross','discount','tax','paid','outstanding','refund','credit'].includes(c.key))).map(c=>sku&&['SALES','PURCHASE','SALES_RETURN','PURCHASE_RETURN','CUSTOMER_SALES','SUPPLIER_PURCHASE','ESTIMATE'].includes(key)&&['payable','amount'].includes(c.key)?{...c,label:'Matching line subtotal'}:c);
}
const counts:Record<ReportKey,readonly string[]>={
 SALES:[],CUSTOMER_SALES:[],PURCHASE:[],SUPPLIER_PURCHASE:[],SALES_RETURN:[],PURCHASE_RETURN:[],PRODUCT_INVENTORY:[],BRANCH_STOCK:[],WAREHOUSE_STOCK:[],STOCK_TRANSFER:['draft','in_transit','received'],PAYMENT_MODE:['saleCount','purchaseCount'],FINANCE_DO:[],WALLET:[],GST:['SALE_total','PURCHASE_total','SALES_RETURN_total','PURCHASE_RETURN_total'],NON_GST:['SALE_total','PURCHASE_total','SALES_RETURN_total','PURCHASE_RETURN_total'],ESTIMATE:['open','converted'],DELIVERY:['pending','dispatched','completed','scheduled'],LEADS:['new','in_progress','follow_up_scheduled','converted','lost'],COMPLAINTS:['pending','resolved'],ATTENDANCE:['present','absent','notMarked','unknown'],WORKFORCE:[],ISSUED_PAYROLL:[]
};
const monetary:Partial<Record<ReportKey,readonly string[]>>={
 FINANCE_DO:['invoicePayable','expectedNet','customerDue','actualCustomer','remainingCustomer'],ISSUED_PAYROLL:['gross','deduction','net'],SALES:['amount','gross','discount','tax','paid','outstanding'],CUSTOMER_SALES:['amount'],PURCHASE:['amount','paid','outstanding'],SUPPLIER_PURCHASE:['amount'],SALES_RETURN:['amount','refund','credit'],PURCHASE_RETURN:['amount','refund','credit'],PAYMENT_MODE:['saleAmount','purchaseAmount'],WALLET:['credit','debit','net'],ESTIMATE:['open_amount','converted_amount'],GST:['SALE_taxable','SALE_tax','SALE_amount','PURCHASE_taxable','PURCHASE_tax','PURCHASE_amount','SALES_RETURN_taxable','SALES_RETURN_tax','SALES_RETURN_amount','PURCHASE_RETURN_taxable','PURCHASE_RETURN_tax','PURCHASE_RETURN_amount'],NON_GST:['SALE_taxable','SALE_tax','SALE_amount','PURCHASE_taxable','PURCHASE_tax','PURCHASE_amount','SALES_RETURN_taxable','SALES_RETURN_tax','SALES_RETURN_amount','PURCHASE_RETURN_taxable','PURCHASE_RETURN_tax','PURCHASE_RETURN_amount']
};
const quantityKeys=new Set<ReportKey>(['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK']);
const labels:Record<string,string>={invoicePayable:'Invoice payable',expectedNet:'Expected finance allocation',customerDue:'Customer down payment due',actualCustomer:'Recorded customer allocation',remainingCustomer:'Remaining customer due',total:'Total records',amount:'Amount',gross:'Gross',discount:'Discount',tax:'Tax',paid:'Recorded paid',outstanding:'Outstanding',refund:'Refund',credit:'Credit',debit:'Debit',net:'Scoped net flow',saleCount:'Sale allocations',purchaseCount:'Purchase allocations',saleAmount:'Sale payment amount',purchaseAmount:'Purchase payment amount',open_amount:'Open estimate value',converted_amount:'Converted estimate value',notMarked:'Not marked',in_transit:'In transit',follow_up_scheduled:'Follow-up scheduled',in_progress:'In progress'};
function human(k:string){return labels[k]??k.toLowerCase().replaceAll('_',' ').replace(/^./,v=>v.toUpperCase());}
function integer(v:unknown,signed=false):string{if(typeof v!=='string'||!(signed?/^(0|-?[1-9][0-9]{0,38})$/:/^(0|[1-9][0-9]{0,38})$/).test(v))throw new Error('Report numeric invariant');return v;}
function quantity(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,38})(?:\.[0-9]{1,6})?$/.test(v))throw new Error('Report quantity invariant');return v;}
function safeText(v:unknown){if(typeof v!=='string'||v.length>1000||/[\u0000-\u001f\u007f-\u009f]/u.test(v))throw new Error('Report text invariant');return v;}
function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Report row invariant');return v as Record<string,unknown>;}
function refId(v:unknown){if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))throw new Error('Report identity invariant');return v;}
function cell(kind:Kind,v:unknown):string|null|{label:string;amount:string}[]|{product:string;sku:string;unit:string;quantity:string;transit:string}[]{
 if(v===null||v===undefined)return null;
 if(kind==='MINOR'||kind==='COUNT')return integer(v,kind==='MINOR');
 if(kind==='QTY')return quantity(v);
 if(kind==='COMPONENTS'||kind==='QUANTITIES'){
  if(!Array.isArray(v)||v.length>600)throw new Error('Report collection invariant');
  return kind==='COMPONENTS'?v.map(x=>{const r=object(x);return {label:safeText(r.label),amount:integer(r.amount)};}):v.map(x=>{const r=object(x);return {product:safeText(r.product),sku:safeText(r.sku),unit:safeText(r.unit),quantity:quantity(r.quantity),transit:quantity(r.transit)};});
 }
 return safeText(v);
}
const detail:Partial<Record<ReportKey,{actions:string[];path:string}>>={SALES:{actions:['sales.invoice.view'],path:'/sales/'},PURCHASE:{actions:['purchases.view','locations.context'],path:'/purchases/'},CUSTOMER_SALES:{actions:['reports.sales.view'],path:'/reports/SALES/'},SUPPLIER_PURCHASE:{actions:['reports.purchase.view'],path:'/reports/PURCHASE/'},SALES_RETURN:{actions:['sales_returns.view','sales_returns.history'],path:'/sales-returns/history/'},PURCHASE_RETURN:{actions:['purchase_returns.view','purchase_returns.history'],path:'/purchase-returns/history/'},STOCK_TRANSFER:{actions:['stock_transfers.view'],path:'/stock-transfers/'},ESTIMATE:{actions:['estimates.view','locations.context'],path:'/estimates/'},DELIVERY:{actions:['delivery.bookings.view'],path:'/delivery/'},LEADS:{actions:['leads.view'],path:'/leads/'},COMPLAINTS:{actions:['complaints.view'],path:'/complaints/'}};
export function presentReport(key:ReportKey,result:{rows:readonly object[];totals:Readonly<Record<string,string>>;amountMeaning?:string|null;empty:boolean;nextCursor:string|null;scopeLabel:string;snapshotAt:string;actions:readonly string[]},sku:boolean){
 if(key==='ISSUED_PAYROLL'&&(!result.actions.includes('reports.issued_payroll.view')||!result.actions.includes('attendance.payroll.view')))throw new Error('Payroll report permission invariant');
 const financeReady=key==='FINANCE_DO'&&result.amountMeaning==='EXPECTED_FINANCE_NOT_SETTLEMENT'&&result.actions.includes('reports.finance_do.view');
 if(key==='FINANCE_DO'&&!financeReady)throw new Error('Finance report receiving invariant');
 if(financeReady){
  const conserved=(r:Readonly<Record<string,unknown>>)=>{const [payable,expected,due,actual,remaining]=['invoicePayable','expectedNet','customerDue','actualCustomer','remainingCustomer'].map(k=>BigInt(integer(r[k])));if(payable!==expected+due||due!==actual+remaining)throw new Error('Finance report conservation invariant');};
  conserved(result.totals);for(const row of result.rows){const r=object(row);conserved(r);if(columns.FINANCE_DO.some(c=>r[c.key]===null||r[c.key]===undefined))throw new Error('Finance report missing facts');}
 }
 const cost=result.actions.includes('purchases.cost_view'),cols=reportColumns(key,result.actions,sku,financeReady);
 const d=detail[key],canOpen=!!d&&d.actions.every(a=>result.actions.includes(a));
 const rows=result.rows.map((v,i)=>{const r=object(v),id=refId(r.id);
  const restricted=!cost&&((key==='PAYMENT_MODE'&&r.direction==='PURCHASE')||((key==='GST'||key==='NON_GST')&&r.direction==='PURCHASE'));
  const cells=cols.map(c=>{const value=restricted&&(c.kind==='MINOR'||c.kind==='COMPONENTS')?null:r[c.key],parsed=cell(c.kind,value);if(c.kind==='COMPONENTS')return {key:c.key,components:parsed as {label:string;amount:string}[]|null};if(c.kind==='QUANTITIES')return {key:c.key,quantities:parsed as {product:string;sku:string;unit:string;quantity:string;transit:string}[]|null};return {key:c.key,value:parsed as string|null};});
  const detailPath=canOpen&&d?d.path+id:quantityKeys.has(key)&&result.actions.includes('products.master.view')?'/products/'+refId(r.familyId)+'/skus/'+id:undefined;
  return {rowKey:String(i+1),cells,...(detailPath?{detailPath}:{})};
 });
 const totals=[{key:'total',label:key==='FINANCE_DO'?'Completed finance DO sales':key==='WORKFORCE'?'Eligible employees':key==='ISSUED_PAYROLL'?'Issued payslips':key==='PAYMENT_MODE'?'Total allocations':key==='ATTENDANCE'?'Employee-day records':key==='CUSTOMER_SALES'?'Total sales invoices':key==='SUPPLIER_PURCHASE'?'Total purchase invoices':quantityKeys.has(key)?'Location / SKU records':'Total records',kind:'COUNT' as const,value:integer(result.totals.total)}];
 const out: {key:string;label:string;kind:'COUNT'|'MINOR'|'QTY';value:string}[]=[...totals];
 for(const k of counts[key])if(result.totals[k]!==undefined)out.push({key:k,label:human(k),kind:'COUNT',value:integer(result.totals[k])});
 for(const k of monetary[key]??[])if(result.totals[k]!==undefined&&(!costReports.has(key)||cost)&&(cost||!['purchaseAmount'].includes(k)&&!k.startsWith('PURCHASE_'))&&!(sku&&['gross','discount','tax','paid','outstanding','refund','credit'].includes(k)))out.push({key:k,label:key==='ISSUED_PAYROLL'&&k==='net'?'Net payable':key==='ISSUED_PAYROLL'&&k==='deduction'?'Deductions':k==='amount'&&sku?'Matching line subtotal':human(k),kind:'MINOR',value:integer(result.totals[k],k==='net')});
 if(sku&&quantityKeys.has(key))for(const k of ['available','damaged','transit'])if(result.totals[k]!==undefined)out.push({key:k,label:human(k),kind:'QTY',value:quantity(result.totals[k])});
 if(result.rows.length>50||result.empty&&(result.rows.length!==0||result.nextCursor!==null)||result.empty!==(result.totals.total==='0'))throw new Error('Report result invariant');
 return {key,columns:cols,rows,totals:out,scopeLabel:result.scopeLabel,snapshotAt:result.snapshotAt,empty:result.empty,nextCursor:result.nextCursor,amountMeaning:result.amountMeaning??null};
}
