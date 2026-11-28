/** Fixed owner-only source permissions. No future action registration or HTTP exposure. */
export const WALLET_SOURCE_POLICY = {
 SALE_DEBIT:{kind:'DEBIT',action:'sales.pos.complete',required:['sales.pos.complete','sales.pos.payment_record','wallet.balance_view','customers.lookup']},
 RETURN_CREDIT:{kind:'CREDIT',action:'sales_returns.credit_record',required:['sales_returns.complete','sales_returns.credit_record','wallet.credit','customers.lookup']},
} as const;
export type OwnerSource=keyof typeof WALLET_SOURCE_POLICY;
export function permitsWalletSource(source:OwnerSource,actions:readonly string[]):boolean{
 return Object.hasOwn(WALLET_SOURCE_POLICY,source)&&WALLET_SOURCE_POLICY[source].required.every(action=>actions.includes(action));
}
export function walletSourceLocks(source:OwnerSource,sourceRef:string,actorId:string,requestKey:string):string[]{
 return ['wallet|'+source+'|'+sourceRef,'wallet|operation|'+actorId+'|'+WALLET_SOURCE_POLICY[source].action+'|'+requestKey].sort();
}
