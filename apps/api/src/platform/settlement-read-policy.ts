import {ApiFault} from './http-fault.ts';
/** India business-day reporting boundary; date-only values never use browser time. */
function dateValue(value:unknown,field:string):string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000-'))throw new ApiFault(422,{code:'VALIDATION',field,message:'Choose a valid date.'});
 const d=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==value)throw new ApiFault(422,{code:'VALIDATION',field,message:'Choose a valid date.'});
 return value;
}
export function settlementDateRange(asOf:unknown,from?:unknown,now:Date=new Date()){
 const today=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Kolkata'}).formatToParts(now);
 const current=['year','month','day'].map(k=>today.find(p=>p.type===k)?.value).join('-');
 const day=asOf===undefined?dateValue(current,'asOf'):dateValue(asOf,'asOf');
 if(day>current)throw new ApiFault(422,{code:'VALIDATION',field:'asOf',message:'Choose today or an earlier date.'});
 const start=from===undefined?undefined:dateValue(from,'from');
 if(start&&start>day)throw new ApiFault(422,{code:'VALIDATION',field:'from',message:'Choose a start date on or before the end date.'});
 const end=new Date(new Date(day+'T00:00:00+05:30').getTime()+86400000).toISOString();
 return {asOf:day,endExclusive:end,...(start?{from:start,startInclusive:new Date(start+'T00:00:00+05:30').toISOString()}: {})};
}
export type SettlementAggregateRow={invoice_count:string;unresolved_count:string;billed_minor:string;settled_minor:string|null;due_minor:string|null;pending_count:string|null;external_minor?:string|null;expected_minor?:string|null};
/** SQL aggregate values can exceed one invoice's signed-bigint bound. Use
 * decimal strings rather than Number, and never turn incomplete totals into 0. */
export function settlementAggregate(row:SettlementAggregateRow,asOf:string){
 const integer=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v)&&v===v.trim()&&v.length<=40;
 const inconsistent=()=>new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The recorded payment totals could not be confirmed.'});
 if(!integer(row.invoice_count)||!integer(row.unresolved_count)||!integer(row.billed_minor)||BigInt(row.unresolved_count)>BigInt(row.invoice_count))throw inconsistent();
 const base={invoiceCount:row.invoice_count,billedMinor:row.billed_minor,asOf,unresolvedCount:row.unresolved_count};
 if(row.unresolved_count!=='0')return {invoiceCount:base.invoiceCount,billedMinor:base.billedMinor,asOf,state:'REVIEW_REQUIRED' as const,message:'Some invoice payment histories require verification before an outstanding total can be shown.'};
 const expected=row.expected_minor===undefined?'0':row.expected_minor;
 if(!integer(row.settled_minor)||!integer(row.due_minor)||!integer(row.pending_count)||!integer(expected)||BigInt(row.pending_count)>BigInt(row.invoice_count)||BigInt(row.settled_minor)+BigInt(row.due_minor)+BigInt(expected)!==BigInt(row.billed_minor))throw inconsistent();
 if(row.external_minor!==undefined&&(!integer(row.external_minor)||BigInt(row.external_minor)>BigInt(row.settled_minor)))throw inconsistent();
 return {...base,state:'AVAILABLE' as const,settledMinor:row.settled_minor,outstandingMinor:row.due_minor,pendingInvoiceCount:row.pending_count,...(row.external_minor!==undefined?{externalCollectedMinor:row.external_minor}:{})};
}

export function statementAnchor(value:string){
 try{
  const x=JSON.parse(value);
  if(!Array.isArray(x)||x.length!==3||typeof x[0]!=='string'||typeof x[1]!=='string'||!Number.isFinite(Date.parse(x[0]))||!Number.isFinite(Date.parse(x[1]))||!Number.isInteger(x[2])||x[2]<0||x[2]>3||Date.parse(x[1])>Date.parse(x[0]))throw Error('cursor');
  return {snapshot:x[0] as string,occurredAt:x[1] as string,priority:x[2] as number};
 }catch{throw new ApiFault(422,{code:'VALIDATION',field:'cursor',message:'Refresh the transaction statement to continue.'});}
}

/** Single completed invoice projection; distinct from original issue detail and
 * party aggregates. No write/print action is offered by this source candidate. */
export type SettlementDocumentRow={payable_minor:string;paid_minor:string;later_net:string;settled:string;due:string;expected_minor:string;review_required:boolean};
export function settlementDocumentSummary(row:SettlementDocumentRow,owner:'sales'|'purchases'){
 const integer=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v)&&v===v.trim()&&v.length<=40;
 const inconsistent=()=>new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The recorded invoice payment totals could not be confirmed.'});
 if(!integer(row.payable_minor)||!integer(row.paid_minor)||!integer(row.later_net)||typeof row.review_required!=='boolean'||BigInt(row.paid_minor)>BigInt(row.payable_minor))throw inconsistent();
 const base={issuePayableMinor:row.payable_minor,issuePaidMinor:row.paid_minor,laterNetMinor:row.later_net,allowedActions:[owner+'.settlement.view']};
 if(row.review_required)return {...base,state:'REVIEW_REQUIRED' as const,message:'Payment history needs verification before the current balance can be shown.'};
 if(!integer(row.settled)||!integer(row.due)||!integer(row.expected_minor)||(owner==='purchases'&&row.expected_minor!=='0')||BigInt(row.paid_minor)+BigInt(row.later_net)!==BigInt(row.settled)||BigInt(row.settled)+BigInt(row.due)+BigInt(row.expected_minor)!==BigInt(row.payable_minor))throw inconsistent();
 return {...base,state:'AVAILABLE' as const,currentSettledMinor:row.settled,currentOutstandingMinor:row.due,...(owner==='sales'&&row.expected_minor!=='0'?{expectedFinanceMinor:row.expected_minor}:{})};
}

export type SettlementHistoryRow={id:string;kind:'RECORD'|'REVERSE';display:string;amountMinor:string;beforeOutstandingMinor:string;afterOutstandingMinor:string;recordedAt:string;mode:string;ordinal:string};
export function settlementHistoryEvent(row:SettlementHistoryRow){
 const integer=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v)&&v===v.trim()&&v.length<=19&&BigInt(v)<=9223372036854775807n;
 const fail=()=>new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The recorded payment history could not be confirmed.'});
 if(!row||!integer(row.amountMinor)||row.amountMinor==='0'||!integer(row.ordinal)||row.ordinal==='0'||!integer(row.beforeOutstandingMinor)||!integer(row.afterOutstandingMinor)||!row.display||!row.display.trim()||!['CASH','UPI','CARD'].includes(row.mode)||!['RECORD','REVERSE'].includes(row.kind)||!Number.isFinite(Date.parse(row.recordedAt)))throw fail();
 const diff=BigInt(row.beforeOutstandingMinor)-BigInt(row.afterOutstandingMinor);
 if(diff!==(row.kind==='RECORD'?BigInt(row.amountMinor):-BigInt(row.amountMinor)))throw fail();
 const {ordinal,...view}=row;
 return view;
}
export function settlementHistoryOrdinal(value:string){
 if(!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>9223372036854775807n)throw new ApiFault(422,{code:'VALIDATION',field:'cursor',message:'Refresh the payment history to continue.'});
 return value;
}
