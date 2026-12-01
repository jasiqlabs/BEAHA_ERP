/** US002 draft owner arithmetic. Input amounts come from the verified sale
 * quote and immutable DO evidence; policy comes from the protected policy owner.
 * A successful calculation is not a payment, receipt, DO reservation or sale. */
const MAX=9223372036854775807n;
const invalid=()=>({status:'AMOUNT_MISMATCH' as const});
function rawReview(payable:unknown,net:unknown){
 if(typeof payable!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(payable)||BigInt(payable)>MAX||BigInt(payable)===0n||typeof net!=='string'||!/^(0|[1-9][0-9]{0,14})(?:\.[0-9]{1,6})?$/.test(net))return null;
 const [whole,decimal='']=net.split('.'),scale=Math.max(2,decimal.length),divisor=10n**BigInt(scale-2);
 const sourceUnits=BigInt(whole!)*10n**BigInt(scale)+BigInt(decimal.padEnd(scale,'0'));
 const payableUnits=BigInt(payable)*divisor;
 if(sourceUnits<=0n||sourceUnits>payableUnits)return null;
 const due=(payableUnits-sourceUnits).toString().padStart(scale+1,'0');
 return {raw:{payableMinor:payable,rawNetDisbursement:net,rawCustomerDownPayment:due.slice(0,-scale)+'.'+due.slice(-scale)},sourceUnits,divisor};
}
export function calculateFinanceReview(payableMinor:unknown,rawNetDisbursement:unknown,protectedPolicy:unknown){
 const review=rawReview(payableMinor,rawNetDisbursement);if(!review)return invalid();
 const {raw,sourceUnits,divisor}=review;
 const unavailable=()=>({status:'CONFIG_REQUIRED' as const,...raw});
 if(!protectedPolicy||typeof protectedPolicy!=='object'||Array.isArray(protectedPolicy))return unavailable();
 const p=protectedPolicy as Record<string,unknown>;
 if(typeof p.revision!=='string'||!/^[0-9a-f]{64}$/.test(p.revision)||p.allocationRule!=='EXPECTED_NET_ACTUAL_DP'||p.receiptRule!=='SEPARATE_FINANCE_ALLOCATION_AND_ACTUAL_COLLECTION')return unavailable();
 let netMinor:bigint;
 if(p.netPaiseRule==='EXACT_PAISE'){if(sourceUnits%divisor!==0n)return unavailable();netMinor=sourceUnits/divisor;}
 else if(p.netPaiseRule==='HALF_UP_PAISE')netMinor=(sourceUnits+divisor/2n)/divisor;
 else return unavailable();
 const payable=BigInt(raw.payableMinor);if(netMinor<=0n||netMinor>payable||netMinor>MAX)return invalid();
 // The quantized DP is the balancing due, never a claim of customer collection.
 return {status:'REVIEW_READY' as const,...raw,policyRevision:p.revision,expectedFinanceMinor:netMinor.toString(),customerDownPaymentDueMinor:(payable-netMinor).toString()};
}

/** Reconcile only the ordinary payment total from the same server-verified
 * signed sale quote. These are proposed allocations, not actual collections.
 * The finance allocation is distinct; never add it to an ordinary payment mode. */
export function reconcileFinanceReviewPayments(review:ReturnType<typeof calculateFinanceReview>,proposedOrdinaryMinor:unknown){
 if(review.status!=='REVIEW_READY')return review;
 if(typeof proposedOrdinaryMinor!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(proposedOrdinaryMinor)||BigInt(proposedOrdinaryMinor)>MAX)return {status:'AMOUNT_MISMATCH' as const};
 const proposed=BigInt(proposedOrdinaryMinor),due=BigInt(review.customerDownPaymentDueMinor);
 if(proposed>due)return {status:'PAYMENT_EXCEEDS_DOWN_PAYMENT' as const};
 return {...review,proposedCustomerPaymentMinor:proposed.toString(),remainingCustomerDownPaymentMinor:(due-proposed).toString()};
}

/** Posted report values: no inference from raw lender amounts or email state.
 * The stored expected allocation is not a confirmed lender settlement. */
export function financeReportAmounts(payableValue:unknown,expectedValue:unknown,actualValue:unknown){
 function minor(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)throw new Error('Finance report stored amount invariant');return BigInt(v);}
 const payable=minor(payableValue),expected=minor(expectedValue),actual=minor(actualValue);
 if(expected<=0n||expected+actual>payable)throw new Error('Finance report amount conservation invariant');
 return {invoicePayable:String(payable),expectedNet:String(expected),customerDue:String(payable-expected),actualCustomer:String(actual),remainingCustomer:String(payable-expected-actual)};
}
