/** Fixed wallet source permission and direction policies; no future action registration. */
export const WALLET_SOURCE_POLICY = {
 MANUAL_CREDIT:{kind:'CREDIT',action:'wallet.credit',purpose:'wallet.credit',required:['wallet.credit','customers.lookup']},
 SALE_DEBIT:{kind:'DEBIT',action:'sales.pos.complete',purpose:'wallet.balance_view',required:['sales.pos.complete','sales.pos.payment_record','wallet.balance_view','customers.lookup']},
 RETURN_CREDIT:{kind:'CREDIT',action:'sales_returns.credit_record',purpose:'wallet.credit',required:['sales_returns.complete','sales_returns.credit_record','wallet.credit','customers.lookup']},
} as const;
export type WalletSource=keyof typeof WALLET_SOURCE_POLICY;
export type OwnerSource=Exclude<WalletSource,'MANUAL_CREDIT'>;
export function permitsWalletSource(source:WalletSource,actions:readonly string[]):boolean{
 return Object.hasOwn(WALLET_SOURCE_POLICY,source)&&WALLET_SOURCE_POLICY[source].required.every(action=>actions.includes(action));
}
export function walletSourceLocks(source:WalletSource,sourceRef:string,actorId:string,requestKey:string):string[]{
 // Canonical sorted lock order shared by manual and receiving source operations.
 return ['wallet|operation|'+actorId+'|'+WALLET_SOURCE_POLICY[source].action+'|'+requestKey,'wallet|'+source+'|'+sourceRef].sort();
}
