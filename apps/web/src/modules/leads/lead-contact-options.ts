import type {CustomerMinimal,CustomerPage,LeadPage,LeadSummary} from '@beaha/contracts';

export type LeadContactOption=
 |{id:string;name:string;kind:'lead';lead:LeadSummary}
 |{id:string;name:string;kind:'customer';customer:CustomerMinimal;mobile?:string};

/** Existing read contracts only. A customer may be linked only from the exact authorized lookup.
 * Mobile is the user's own normalized input or authorized detail read, never reconstructed from a masked list record. */
export async function loadLeadContactOptions(input:{search:string;exactMobile?:string;cursor:string|null;readLeads?: (search:string,cursor:string|null)=>Promise<LeadPage>;readCustomers?: (search:string,cursor:string|null)=>Promise<CustomerPage>;lookupCustomer?: (mobile:string)=>Promise<CustomerMinimal|null>}){
 const search=input.search.trim();
 if(search.length<2)return {items:[] as LeadContactOption[],nextCursor:null};
 const exactMobile=input.exactMobile;
 if(exactMobile!==undefined&&(!/^\+91[6-9][0-9]{9}$/.test(exactMobile)||!/^\+?[0-9 -]+$/.test(search)||!([exactMobile,exactMobile.slice(3)].includes(search.replace(/[ -]/g,'')))))throw new Error('Enter the complete mobile number to find a customer.');
 const [page,customerPage,customer]=await Promise.all([
  input.readLeads?input.readLeads(search,input.cursor):Promise.resolve(undefined),
  !input.cursor&&input.readCustomers?input.readCustomers(search,null):Promise.resolve(undefined),
  !input.cursor&&exactMobile&&input.lookupCustomer?input.lookupCustomer(exactMobile):Promise.resolve(null)
 ]);
 const items:LeadContactOption[]=(page?.items??[]).map<LeadContactOption>(lead=>({id:'lead:'+lead.id,name:lead.name,kind:'lead',lead}));
 const seenCustomers=new Set<string>();
 if(customer&&exactMobile){
  if(customer.mobileDisplay!=='+91 ••••••'+exactMobile.slice(-4))throw new Error('Customer identity could not be confirmed. Search again.');
  seenCustomers.add(customer.id);
  items.push({id:'customer:'+customer.id,name:customer.name,kind:'customer',customer,mobile:exactMobile});
 }
 for(const row of customerPage?.items??[]){
  if(seenCustomers.has(row.id))continue;
  seenCustomers.add(row.id);
  items.push({id:'customer:'+row.id,name:row.name,kind:'customer',customer:{id:row.id,name:row.name,mobileDisplay:row.mobileDisplay}});
 }
 return {items,nextCursor:page?.nextCursor??null};
}
