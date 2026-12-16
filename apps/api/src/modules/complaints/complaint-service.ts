import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions,requireAdminKeys,changeDigest,assertSamePayload,pageInput,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern,stale,nextVersion} from '../identity/public.ts';
import {complaintBranch,complaintBranches,authorizedReportLocations} from '../locations/public.ts';
import {complaintCustomerMatches,admitComplaintLookup,customerSnapshot} from '../customers/public.ts';
import {complaintPhysicalMatches} from '../inventory/public.ts';
import {complaintProductIdentity} from '../products/public.ts';
import {complaintSaleIdentity,complaintInvoiceLink} from '../sales/public.ts';
import {complaintContact,complaintLookup,complaintResolution,complaintFilters,complaintFilterFields} from './complaint-input.ts';
import {verifyComplaintContact} from './complaint-linkage.ts';
type Op={actor_id:string;action_key:ComplaintAction;request_key:string;branch_id:string;result_ref:string;result_version:string;payload_digest:Buffer;lookup_required:boolean;customer_lookup_required:boolean};
type Row={id:string;number:string;branch_id:string;branch_name:string;branch_active:boolean;customer_id:string|null;customer_name:string;mobile_e164:string;address:string;sku_id:string|null;product_name:string;brand_name:string|null;company_name:string|null;category_name:string|null;unit_id:string|null;serial_display:string|null;imei_display:string|null;source_sale_id:string|null;complaint_kind:'WARRANTY'|'SERVICE';state:'PENDING'|'RESOLVED';description:string;version:string;created_at:Date;cursor_at:string};
const action='complaints.create' as const;
type ComplaintAction='complaints.create'|'complaints.edit'|'complaints.resolve';
function receipt(o:Pick<Op,'result_ref'|'result_version'>){return {state:'CONFIRMED' as const,resultRef:o.result_ref,resultVersion:String(o.result_version)};}
async function operation(tx:Tx,a:AuthorizedIdentity,key:string,command:ComplaintAction=action){return tx<Op>('complaints_operation').where({actor_id:a.user.id,action_key:command,request_key:key}).first();}
async function currentReceipt(tx:Tx,a:AuthorizedIdentity,o:Op,command:ComplaintAction=action){
 await complaintBranch(tx,a,'complaints.view',o.branch_id);await complaintBranch(tx,a,command,o.branch_id);
 if(o.lookup_required)requireActions(a,'complaints.lookup');if(o.customer_lookup_required)requireActions(a,'customers.lookup');
 return receipt(o);
}
export async function complaintOperationStatus(tx:Tx,a:AuthorizedIdentity,key:unknown,raw:unknown){
 const {q}=pageInput(raw,['action']);const command=q.action;if((command!=='complaints.create'&&command!=='complaints.edit'&&command!=='complaints.resolve')||Object.keys(q).length!==1)throw invalid('action','Choose the original complaint action.');
 requireActions(a,'complaints.view',command);
 const o=await operation(tx,a,id(key,'requestKey'),command);if(!o)throw absent();return currentReceipt(tx,a,o,command);
}
/** Atomic registration. The enclosing identity owner owns the transaction and bounded retry. */
export async function createComplaint(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'complaints.view',action);
 const x=complaintContact(raw,true),branchId=x.branchId!;
 await complaintBranch(tx,a,action,branchId);
 const lookupRequired=Boolean(x.customerId||x.skuId||x.unitId||x.sourceSaleId),customerLookupRequired=Boolean(x.customerId||x.sourceSaleId);
 if(lookupRequired)requireActions(a,'complaints.lookup');if(customerLookupRequired)requireActions(a,'customers.lookup');
 const digest=changeDigest(requireAdminKeys(env).operation,action,null,x);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['complaints|'+a.user.id+'|'+action+'|'+x.requestKey]);
 const old=await operation(tx,a,x.requestKey);
 if(old){if(old.branch_id!==branchId)throw denied();const result=await currentReceipt(tx,a,old);assertSamePayload(old.payload_digest,digest);return result;}
 await complaintBranch(tx,a,action,branchId,true);
 const data=await verifyComplaintContact(tx,a,branchId,x,action),ref=randomUUID();
 await tx('complaints_record').insert({id:ref,branch_id:branchId,...data,created_by:a.user.id});
 await tx('complaints_history').insert({id:randomUUID(),complaint_id:ref,branch_id:branchId,actor_id:a.user.id,action:'CREATE',version:'1',request_key:x.requestKey,safe_changes:JSON.stringify({fields:['contact','product','device','kind','description'],policyVersion:a.policyVersion,verifiedLink:lookupRequired})});
 await tx('complaints_operation').insert({actor_id:a.user.id,action_key:action,request_key:x.requestKey,branch_id:branchId,payload_digest:digest,result_ref:ref,result_version:'1',lookup_required:lookupRequired,customer_lookup_required:customerLookupRequired});
 noteWorkspaceChange(tx,branchId,'complaint');
 return receipt({result_ref:ref,result_version:'1'});
}
function directory(tx:Tx,a:AuthorizedIdentity){return tx('complaints_record as c').join(complaintBranches(tx,a,'complaints.view').as('b'),'b.id','c.branch_id');}
function columns(tx:Tx){return ['c.id','c.number','c.branch_id','b.name as branch_name','b.active as branch_active','c.customer_name','c.mobile_e164','c.product_name','c.complaint_kind','c.state','c.version','c.created_at',tx.raw("to_char(c.created_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') AS cursor_at")];}
function summary(r:Row,a:AuthorizedIdentity){return {id:r.id,numberDisplay:'CMP-'+r.number,branchId:r.branch_id,branchName:r.branch_name,customerName:r.customer_name,mobileDisplay:'+91 ••••••'+r.mobile_e164.slice(-4),productName:r.product_name,kind:r.complaint_kind,state:r.state,version:String(r.version),createdAt:new Date(r.created_at).toISOString(),allowedActions:a.actions.filter(k=>['complaints.view','complaints.history'].includes(k))};}
async function detailRow(tx:Tx,a:AuthorizedIdentity,target:string){
 const r=await directory(tx,a).where('c.id',target).select(...columns(tx),'c.customer_id','c.address','c.sku_id','c.brand_name','c.company_name','c.category_name','c.unit_id','c.serial_display','c.imei_display','c.source_sale_id','c.description').first() as Row|undefined;
 if(!r)throw absent();return r;
}
export async function complaintDetail(tx:Tx,a:AuthorizedIdentity,target:unknown){
 const r=await detailRow(tx,a,id(target,'complaintId'));
 const result=summary(r,a),pending=r.state==='PENDING'&&r.branch_active,linked=Boolean(r.customer_id||r.sku_id||r.unit_id||r.source_sale_id),customerLinked=Boolean(r.customer_id||r.source_sale_id);
 const canEdit=pending&&a.actions.includes('complaints.edit')&&(!linked||a.actions.includes('complaints.lookup'))&&(!customerLinked||a.actions.includes('customers.lookup'));
 if(canEdit)result.allowedActions.push('complaints.edit');if(pending&&a.actions.includes('complaints.resolve'))result.allowedActions.push('complaints.resolve');
 const resolution=r.state==='RESOLVED'?await tx('complaints_resolution').where({complaint_id:r.id,branch_id:r.branch_id}).first('notes','resolved_at') as {notes:string;resolved_at:Date}|undefined:null;
 if(r.state==='RESOLVED'&&!resolution)throw new Error('Complaint resolution invariant');
 const sourceInvoice=r.source_sale_id&&a.actions.includes('sales.invoice.view')?await complaintInvoiceLink(tx,a,r.branch_id,r.source_sale_id):null;
 return {...result,mobile:r.mobile_e164,address:r.address,brandName:r.brand_name,companyName:r.company_name,categoryName:r.category_name,serial:r.serial_display,imei:r.imei_display,description:r.description,verifiedDevice:Boolean(r.unit_id),verifiedSale:Boolean(r.source_sale_id),...(sourceInvoice?{sourceInvoice}:{}),resolution:resolution?{notes:resolution.notes,at:new Date(resolution.resolved_at).toISOString()}:null,...(canEdit?{editSource:{customerId:r.customer_id,skuId:r.sku_id,unitId:r.unit_id,sourceSaleId:r.source_sale_id}}:{})};
}
export async function complaintHistory(tx:Tx,a:AuthorizedIdentity,target:unknown,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'complaints.view','complaints.history');const r=await detailRow(tx,a,id(target,'complaintId'));const {limit,cursor}=pageInput(raw),key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'complaint-history',{id:r.id,limit}),anchor=decodeCursor(key,binding,cursor);
 const q=tx('complaints_history').where({complaint_id:r.id,branch_id:r.branch_id}).select('id','action','at','version');if(anchor)q.where('version','<',anchor[0]);
 const rows=await q.orderBy('version','desc').limit(limit+1) as {id:string;action:string;at:Date;version:string}[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(h=>({action:h.action,at:new Date(h.at).toISOString(),version:String(h.version)})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[String(last.version),last.id]):null};
}
export async function complaintBranchOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const {q}=pageInput(raw,['search','action']);if(q.limit!==undefined||q.cursor!==undefined)throw invalid('search','Search for an assigned branch.');
 const command=q.action??'complaints.create';if(command!=='complaints.create'&&command!=='complaints.view')throw invalid('action','Choose a valid complaint branch filter.');
 const search=searchText(q.search),query=complaintBranches(tx,a,command,command==='complaints.create');
 if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 return {items:await query.orderBy('l.name').orderBy('l.id').limit(50)};
}
type Filters=ReturnType<typeof complaintFilters>;
import type {Knex} from 'knex';
async function filtered(tx:Tx,a:AuthorizedIdentity,f:Filters){
 const query=directory(tx,a);
 if(f.customerId){requireActions(a,'customers.view');query.where('c.customer_id',f.customerId);}
 if(f.branchIds){const allowed=await complaintBranches(tx,a,'complaints.view').whereIn('l.id',f.branchIds);if(allowed.length!==f.branchIds.length)throw denied();query.whereIn('c.branch_id',f.branchIds);}
 applyComplaintFilters(query,f);
 // Avoid awaiting a thenable Knex builder as the return value.
 return {query};
}
function applyComplaintFilters(query:Knex.QueryBuilder,f:Filters){
 if(f.from)query.whereRaw("c.created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[f.from]);
 if(f.to)query.whereRaw("c.created_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[f.to]);
 if(f.state)query.where('c.state',f.state);
 if(f.skuId)query.where('c.sku_id',f.skuId);
 if(f.product)query.whereRaw("lower(c.product_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(f.product)]);
 if(f.brand)query.whereRaw("lower(c.brand_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(f.brand)]);
 if(f.category)query.whereRaw("lower(c.category_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(f.category)]);
 if(f.search)query.where(function(){
  const prefix=prefixPattern(f.search);
  this.whereRaw("lower(c.customer_name) LIKE lower(?) ESCAPE '!'",[prefix]).orWhereRaw("lower(c.product_name) LIKE lower(?) ESCAPE '!'",[prefix])
  .orWhereRaw("lower(c.brand_name) LIKE lower(?) ESCAPE '!'",[prefix]).orWhereRaw("lower(c.company_name) LIKE lower(?) ESCAPE '!'",[prefix])
  .orWhereRaw("lower(c.category_name) LIKE lower(?) ESCAPE '!'",[prefix]).orWhereRaw("lower(c.serial_display)=lower(?)",[f.search])
  .orWhere('c.imei_display',f.search).orWhereRaw("('CMP-'||c.number::text) LIKE upper(?) ESCAPE '!'",[prefix]);
 });
}
const countSql="count(*)::text AS total, count(*) FILTER (WHERE state='PENDING')::text AS pending, count(*) FILTER (WHERE state='RESOLVED')::text AS resolved";
type Counts={total:string;pending:string;resolved:string};
function counts(r:Counts){return {total:String(r.total),pending:String(r.pending),resolved:String(r.resolved)};}
export async function complaintDashboard(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 requireActions(a,'complaints.view','complaints.dashboard.view');
 const {q}=pageInput(raw,complaintFilterFields);if(q.cursor!==undefined||q.limit!==undefined)throw invalid('request','Review the complaint filters.');
 const {query}=await filtered(tx,a,complaintFilters(q));
 const result=await query.select(tx.raw(countSql.replaceAll('WHERE state=','WHERE c.state='))).first() as Counts;
 return counts(result);
}
export async function listComplaints(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 const {q,limit,cursor}=pageInput(raw,complaintFilterFields),filters=complaintFilters(q),key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'complaints-list',{filters,limit}),anchor=decodeCursor(key,binding,cursor);
 const {query}=await filtered(tx,a,filters);
 const canCount=a.actions.includes('complaints.dashboard.view');
 const anchorWhere="(created_at < (?::timestamp AT TIME ZONE 'UTC') OR (created_at = (?::timestamp AT TIME ZONE 'UTC') AND id > ?::uuid))";
 let rows:Row[],totals:Counts|undefined;
 if(canCount){
  // One SQL snapshot for totals and page, even when the requested page is empty.
  const pageQuery=tx('filtered').select('*');
  if(anchor)pageQuery.whereRaw(anchorWhere,[anchor[0],anchor[0],anchor[1]]);
  pageQuery.orderBy('created_at','desc').orderBy('id').limit(limit+1);
  const combined=await tx.with('filtered',query.select(...columns(tx))).with('counts',tx('filtered').select(tx.raw(countSql))).with('page',pageQuery)
   .select('page.*','counts.*').from('counts').leftJoin('page',function(){this.on(tx.raw('TRUE'));}).orderBy('page.created_at','desc').orderBy('page.id') as (Row&Counts)[];
  if(!combined.length)throw new Error('Complaint totals invariant');
  totals=counts(combined[0]!);rows=combined.filter(r=>r.id!==null);
 }else{
  if(anchor)query.whereRaw(anchorWhere.replaceAll('created_at','c.created_at').replace('AND id >','AND c.id >'),[anchor[0],anchor[0],anchor[1]]);
  rows=await query.select(...columns(tx)).orderBy('c.created_at','desc').orderBy('c.id').limit(limit+1) as Row[];
 }
 const page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(r=>summary(r,a)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.cursor_at,last.id]):null,...(totals?{counts:totals}:{})};
}
/** Admission denial is returned (not thrown) so the shared rate-window transaction commits. */
export async function lookupComplaint(tx:Tx,a:AuthorizedIdentity,raw:unknown,source:unknown){
 const x=complaintLookup(raw);
 requireActions(a,'complaints.view','complaints.lookup','customers.lookup');
 await complaintBranch(tx,a,'complaints.lookup',x.branchId);
 if(x.type==='CUSTOMER_MOBILE')return complaintCustomerMatches(tx,a,x.branchId,x.identifier,source);
 if(!await admitComplaintLookup(tx,a,x.branchId,source))return {allowed:false as const,items:[]};
 const units=await complaintPhysicalMatches(tx,a,x.branchId,x.identifier);
 const items=[];
 for(const u of units){
  const sale=u.soldSaleRef?await complaintSaleIdentity(tx,a,x.branchId,u.soldSaleRef,u.skuId,u.unitRef,'complaints.lookup'):null;
  const customer=sale?await customerSnapshot(a,x.branchId,sale.customerId,tx,'complaints.lookup'):null;
  const product=await complaintProductIdentity(tx,a,x.branchId,u.skuId,'complaints.lookup');
  items.push({...product,unitId:u.unitRef,serial:u.serialDisplay,imeis:u.imeis,sourceSaleId:sale?.saleRef??null,sourceInvoiceLabel:sale?.invoiceLabel??null,...(customer?{customerId:customer.id,name:customer.name,mobile:customer.mobile,address:customer.address}:{})});
 }
 return {allowed:true as const,items};
}

/** The identity owner provides the same transaction for the mutation, audit and durable receipt. */
export async function changeComplaint(tx:Tx,a:AuthorizedIdentity,target:unknown,raw:unknown,command:'complaints.edit'|'complaints.resolve',env:Readonly<Record<string,string|undefined>>=process.env){
 if(command!=='complaints.edit'&&command!=='complaints.resolve')throw denied();
 requireActions(a,'complaints.view',command);
 const ref=id(target,'complaintId'),edit=command==='complaints.edit'?complaintContact(raw,false):null,resolve=command==='complaints.resolve'?complaintResolution(raw):null;
 const x=edit??resolve!;
 const hint=await detailRow(tx,a,ref),branchId=hint.branch_id;
 await complaintBranch(tx,a,command,branchId);
 let lookupRequired=!!(edit&&(edit.customerId||edit.skuId||edit.unitId||edit.sourceSaleId)),customerLookupRequired=!!(edit&&(edit.customerId||edit.sourceSaleId));
 if(lookupRequired)requireActions(a,'complaints.lookup');if(customerLookupRequired)requireActions(a,'customers.lookup');
 const digest=changeDigest(requireAdminKeys(env).operation,command,ref,x);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['complaints|'+a.user.id+'|'+command+'|'+x.requestKey]);
 const old=await operation(tx,a,x.requestKey,command);
 if(old){if(old.result_ref!==ref||old.branch_id!==branchId)throw denied();const result=await currentReceipt(tx,a,old,command);assertSamePayload(old.payload_digest,digest);return result;}
 await complaintBranch(tx,a,command,branchId,true);
 if(hint.state!=='PENDING'||String(hint.version)!==x.expectedVersion)throw stale();
 // Resolve only the complaint; revalidate linked owner facts for edits before taking the complaint row lock.
 // Retaining or replacing a verified link needs current lookup authority; removing it is an explicit manual edit.
 if(edit&&(hint.customer_id||hint.sku_id||hint.unit_id||hint.source_sale_id)){
  lookupRequired=true;requireActions(a,'complaints.lookup');if(hint.customer_id||hint.source_sale_id){customerLookupRequired=true;requireActions(a,'customers.lookup');}
 }
 const data=edit?await verifyComplaintContact(tx,a,branchId,edit,'complaints.edit'):{state:'RESOLVED'};
 const row=await tx<Row>('complaints_record').where({id:ref,branch_id:branchId}).forUpdate().first();
 if(!row||row.state!=='PENDING'||String(row.version)!==x.expectedVersion)throw stale();
 const version=nextVersion(String(row.version));
 const changed=await tx('complaints_record').where({id:ref,branch_id:branchId,state:'PENDING',version:x.expectedVersion}).update({...data,version,updated_at:tx.raw('clock_timestamp()')});
 if(changed!==1)throw stale();
 if(resolve)await tx('complaints_resolution').insert({complaint_id:ref,branch_id:branchId,notes:resolve.notes,resolved_by:a.user.id});
 await tx('complaints_history').insert({id:randomUUID(),complaint_id:ref,branch_id:branchId,actor_id:a.user.id,action:edit?'EDIT':'RESOLVE',version,request_key:x.requestKey,safe_changes:JSON.stringify({fields:edit?['contact','product','device','kind','description']:['state','resolution'],policyVersion:a.policyVersion})});
 await tx('complaints_operation').insert({actor_id:a.user.id,action_key:command,request_key:x.requestKey,branch_id:branchId,payload_digest:digest,result_ref:ref,result_version:version,lookup_required:lookupRequired,customer_lookup_required:customerLookupRequired});
 noteWorkspaceChange(tx,branchId,'complaint');
 return receipt({result_ref:ref,result_version:version});
}

/** BE21 read projection: same complaint date/state/product predicate as the local directory.
 * Report permission is not complaint detail permission. No customer, serial, mobile or description. */
export async function complaintReport(tx:Tx,a:AuthorizedIdentity,locationIds:readonly string[],input:{from:string;to:string;status?:string;skuId?:string;product?:string;brand?:string},limit:number,anchor?:readonly [string,string]){
 requireActions(a,'reports.complaints.view');
 if(!Number.isInteger(limit)||limit<1||limit>50)throw invalid('limit','Choose up to 50 records per page.');
 const filters=complaintFilters({from:input.from,to:input.to,state:input.status,skuId:input.skuId,product:input.product,brand:input.brand});
 if(!filters.from||!filters.to||(Date.parse(filters.to)-Date.parse(filters.from))/86400000>=366)throw invalid('to','Choose a date range of up to 366 calendar days.');
 const scope=await authorizedReportLocations(tx,a,'reports.complaints.view');
 const eligible=scope.locations.filter(l=>l.type==='BRANCH'),byId=new Map(eligible.map(l=>[l.id,l]));
 if(new Set(locationIds).size!==locationIds.length||locationIds.some(r=>!byId.has(r)))throw denied();
 const query=tx('complaints_record as c').whereIn('c.branch_id',[...locationIds]);
 applyComplaintFilters(query,filters);
 const totals=await query.clone().select(tx.raw(countSql.replaceAll('WHERE state=','WHERE c.state='))).first() as Counts;
 if(!totals)throw new Error('Complaint report totals invariant');
 if(anchor)query.whereRaw("(c.created_at < (?::timestamp AT TIME ZONE 'UTC') OR (c.created_at = (?::timestamp AT TIME ZONE 'UTC') AND c.id > ?::uuid))",[anchor[0],anchor[0],anchor[1]]);
 const rows=await query.select('c.id','c.number','c.branch_id','c.product_name','c.brand_name','c.state','c.created_at',tx.raw("to_char(c.created_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') AS cursor_at")).orderBy('c.created_at','desc').orderBy('c.id').limit(limit+1) as Pick<Row,'id'|'number'|'branch_id'|'product_name'|'brand_name'|'state'|'created_at'|'cursor_at'>[];
 const page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(r=>({id:r.id,reference:'CMP-'+r.number,location:byId.get(r.branch_id)!.name,date:new Date(r.created_at).toISOString(),product:r.product_name,brand:r.brand_name,state:r.state})),totals:counts(totals),nextAnchor:rows.length>limit&&last?[last.cursor_at,last.id] as [string,string]:undefined};
}
