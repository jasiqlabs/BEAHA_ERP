/** Presentation routing only. Server authorization and exact customer validation remain authoritative. */
export function walletLookupKind(search:string,canSearchName:boolean,completeMobile:boolean):'mobile'|'name'|'none'{
 const term=search.trim();
 if(!term)return 'none';
 if(completeMobile)return 'mobile';
 // Never turn an incomplete mobile lookup into a broader name search.
 return canSearchName&&!/^[+0-9 -]+$/.test(term)?'name':'none';
}
export function walletScopeAccess(actions:readonly string[],branch:{type:string;active:boolean}){
 const lookup=actions.includes('customers.lookup');
 return {balance:lookup&&actions.includes('wallet.balance_view'),history:lookup&&actions.includes('wallet.history_view'),credit:lookup&&actions.includes('locations.context')&&actions.includes('wallet.credit')&&branch.type==='BRANCH'&&branch.active};
}
