import {randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions,requireAdminKeys,changeDigest,assertSamePayload,pageInput,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern} from '../identity/public.ts';
import {complaintBranch,complaintBranches} from '../locations/public.ts';
import {complaintCustomerMatches,admitComplaintLookup,customerSnapshot} from '../customers/public.ts';
import {complaintPhysicalMatches} from '../inventory/public.ts';
import {complaintProductIdentity} from '../products/public.ts';
import {complaintSaleIdentity} from '../sales/public.ts';
import {complaintContact,complaintLookup} from './complaint-input.ts';
import {verifyComplaintContact} from './complaint-linkage.ts';
type Op={branch_id:string;result_ref:string;result_version:string;payload_digest:Buffer;lookup_required:boolean;customer_lookup_required:boolean};
type Row={id:string;number:string;branch_id:string;branch_name:string;branch_active:boolean;customer_id:string|null;customer_name:string;mobile_e164:string;address:string;sku_id:string|null;product_name:string;brand_name:string|null;company_name:string|null;category_name:string|null;unit_id:string|null;serial_display:string|null;imei_display:string|null;source_sale_id:string|null;complaint_kind:'WARRANTY'|'SERVICE';state:'PENDING'|'RESOLVED';description:string;version:string;created_at:Date;cursor_at:string};
const action='complaints.create' as const;
function receipt(o:Pick<Op,'result_ref'|'result_version'>){return {state:'CONFIRMED' as const,resultRef:o.result_ref,resultVersion:String(o.result_version)};}
async function operation(tx:Tx,a:AuthorizedIdentity,key:string){return tx<Op>('complaints_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
async function currentReceipt(tx:Tx,a:AuthorizedIdentity,o:Op){
 await complaintBranch(tx,a,'complaints.view',o.branch_id);await complaintBranch(tx,a,action,o.branch_id);
 if(o.lookup_required)requireActions(a,'complaints.lookup');if(o.customer_lookup_required)requireActions(a,'customers.lookup');
 return receipt(o);
}
export async function complaintOperationStatus(tx:Tx,a:AuthorizedIdentity,key:unknown,raw:unknown){
 const {q}=pageInput(raw,['action']);if(q.action!==action||Object.keys(q).length!==1)throw invalid('action','Choose the original complaint action.');
 requireActions(a,'complaints.view',action);
 const o=await operation(tx,a,id(key,'requestKey'));if(!o)throw absent();return currentReceipt(tx,a,o);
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
 return {...summary(r,a),mobile:r.mobile_e164,address:r.address,brandName:r.brand_name,companyName:r.company_name,categoryName:r.category_name,serial:r.serial_display,imei:r.imei_display,description:r.description,verifiedDevice:Boolean(r.unit_id),verifiedSale:Boolean(r.source_sale_id)};
}
export async function complaintHistory(tx:Tx,a:AuthorizedIdentity,target:unknown,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'complaints.view','complaints.history');const r=await detailRow(tx,a,id(target,'complaintId'));const {limit,cursor}=pageInput(raw),key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'complaint-history',{id:r.id,limit}),anchor=decodeCursor(key,binding,cursor);
 const q=tx('complaints_history').where({complaint_id:r.id,branch_id:r.branch_id}).select('id','action','at','version');if(anchor)q.where('version','<',anchor[0]);
 const rows=await q.orderBy('version','desc').limit(limit+1) as {id:string;action:string;at:Date;version:string}[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(h=>({action:h.action,at:new Date(h.at).toISOString(),version:String(h.version)})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[String(last.version),last.id]):null};
}
export async function complaintBranchOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const {q}=pageInput(raw,['search']);if(q.limit!==undefined||q.cursor!==undefined)throw invalid('search','Search for an assigned branch.');
 const search=searchText(q.search),query=complaintBranches(tx,a,'complaints.create',true);
 if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 return {items:await query.orderBy('l.name').orderBy('l.id').limit(50)};
}
export async function listComplaints(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 const {q,limit,cursor}=pageInput(raw,['search']);const search=searchText(q.search),key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'complaints-list',{search,limit}),anchor=decodeCursor(key,binding,cursor);
 const query=directory(tx,a).select(...columns(tx));
 if(search)query.where(function(){this.whereRaw("lower(c.customer_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereRaw("lower(c.product_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereRaw("lower(c.serial_display)=lower(?)",[search]);});
 if(anchor)query.whereRaw("(c.created_at < (?::timestamp AT TIME ZONE 'UTC') OR (c.created_at = (?::timestamp AT TIME ZONE 'UTC') AND c.id > ?::uuid))",[anchor[0],anchor[0],anchor[1]]);
 const rows=await query.orderBy('c.created_at','desc').orderBy('c.id').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(r=>summary(r,a)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.cursor_at,last.id]):null};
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
