import type {ReturnConfirmed,ReturnSettlementInput} from '@beaha/contracts';
export type ReturnReceiptExpectation={invoiceDisplay:string;totalMinor:string;settlement:readonly ReturnSettlementInput[]};
/** Validate either a direct completion or a recovered receipt against the same saved review. */
export function matchesReturnReceipt(result:ReturnConfirmed,expected:ReturnReceiptExpectation):boolean{
 const sum=(kind:string)=>expected.settlement.filter(v=>v.kind===kind).reduce((n,v)=>n+BigInt(v.amountMinor),0n);
 return result.originalInvoiceDisplay===expected.invoiceDisplay&&result.totalMinor===expected.totalMinor&&BigInt(result.refundMinor)===sum('RECORDED_REFUND')&&BigInt(result.creditMinor)===sum('INTERNAL_STORE_CREDIT');
}
