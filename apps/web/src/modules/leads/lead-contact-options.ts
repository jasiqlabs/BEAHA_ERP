import type {CustomerMinimal,LeadPage,LeadSummary} from '@beaha/contracts';

export type LeadContactOption=
 |{id:string;name:string;kind:'lead';lead:LeadSummary}
 |{id:string;name:string;kind:'customer';customer:CustomerMinimal;mobile:string};

/** Existing read contracts only. A customer may be linked only from the exact authorized lookup.
 * Mobile is the user's own normalized input, never reconstructed from a masked list record. */
export async function loadLeadContactOptions(input:{search:string;exactMobile?:string;cursor:string|null;readLeads?: (search:string,cursor:string|null)=>Promise<LeadPage>;lookupCustomer?: (mobile:string)=>Promise<CustomerMinimal|null>}){
 const search=input.search.trim();
 if(search.length<2)return {items:[] as LeadContactOption[],nextCursor:null};
 const [page,customer]=await Promise.all([
  input.readLeads?input.readLeads(search,input.cursor):Promise.resolve(undefined),
  !input.cursor&&input.exactMobile&&input.lookupCustomer?input.lookupCustomer(input.exactMobile):Promise.resolve(null)
 ]);
 const items:LeadContactOption[]=(page?.items??[]).map(lead=>({id:'lead:'+lead.id,name:lead.name,kind:'lead',lead}));
 if(customer&&input.exactMobile){
  if(!/^\+91[6-9][0-9]{9}$/.test(input.exactMobile)||customer.mobileDisplay!=='+91 ••••••'+input.exactMobile.slice(-4))throw new Error('Customer identity could not be confirmed. Search again.');
  items.push({id:'customer:'+customer.id,name:customer.name,kind:'customer',customer,mobile:input.exactMobile});
 }
 return {items,nextCursor:page?.nextCursor??null};
}
