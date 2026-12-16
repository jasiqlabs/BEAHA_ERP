import type {CustomerMinimal,LeadPage,LeadSummary} from '@beaha/contracts';

export type LeadContactOption=
 |{id:string;name:string;kind:'lead';lead:LeadSummary}
 |{id:string;name:string;kind:'customer';customer:CustomerMinimal;mobile:string};

/** Existing read contracts only. A customer may be linked only from the exact authorized lookup.
 * Mobile is the user's own normalized input, never reconstructed from a masked list record. */
export async function loadLeadContactOptions(input:{search:string;exactMobile?:string;cursor:string|null;readLeads?: (search:string,cursor:string|null)=>Promise<LeadPage>;lookupCustomer?: (mobile:string)=>Promise<CustomerMinimal|null>}){
 const search=input.search.trim();
 if(search.length<2)return {items:[] as LeadContactOption[],nextCursor:null};
 const exactMobile=input.exactMobile;
 if(exactMobile!==undefined&&(!/^\+91[6-9][0-9]{9}$/.test(exactMobile)||!/^\+?[0-9 -]+$/.test(search)||!([exactMobile,exactMobile.slice(3)].includes(search.replace(/[ -]/g,'')))))throw new Error('Enter the complete mobile number to find a customer.');
 const [page,customer]=await Promise.all([
  input.readLeads?input.readLeads(search,input.cursor):Promise.resolve(undefined),
  !input.cursor&&exactMobile&&input.lookupCustomer?input.lookupCustomer(exactMobile):Promise.resolve(null)
 ]);
 const items:LeadContactOption[]=(page?.items??[]).map<LeadContactOption>(lead=>({id:'lead:'+lead.id,name:lead.name,kind:'lead',lead}));
 if(customer&&exactMobile){
  if(customer.mobileDisplay!=='+91 ••••••'+exactMobile.slice(-4))throw new Error('Customer identity could not be confirmed. Search again.');
  items.push({id:'customer:'+customer.id,name:customer.name,kind:'customer',customer,mobile:exactMobile});
 }
 return {items,nextCursor:page?.nextCursor??null};
}
