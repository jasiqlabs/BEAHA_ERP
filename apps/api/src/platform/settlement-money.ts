/** Pure paise arithmetic for verified original and subsequent settlement facts. */
export type SettlementFacts = Readonly<{
  issuePayableMinor: string;
  issuePaidMinor: string;
  expectedFinanceMinor: string;
  laterNetMinor: string;
}>;
export type SettlementBalance = SettlementFacts & Readonly<{
  partyPayableMinor: string;
  currentSettledMinor: string;
  partyOutstandingMinor: string;
  totalUnallocatedMinor: string;
  status: 'UNPAID' | 'PARTIALLY_PAID' | 'SETTLED';
}>;
export class SettlementMoneyError extends Error {
  readonly code: 'INVALID_AMOUNT' | 'INCONSISTENT_BALANCE' | 'OVERPAYMENT';
  constructor(code: 'INVALID_AMOUNT' | 'INCONSISTENT_BALANCE' | 'OVERPAYMENT', message: string) {
    super(message);
    this.name = 'SettlementMoneyError';
    this.code = code;
  }
}
const MAX_MINOR = 9223372036854775807n;
function parseMinor(value: unknown, code: 'INVALID_AMOUNT' | 'INCONSISTENT_BALANCE'): bigint {
  const message = code === 'INVALID_AMOUNT' ? 'Enter a valid payment amount.' : 'This invoice balance requires review before payment.';
  if (typeof value !== 'string' || value.length > 19 || value.trim() !== value || !/^(?:0|[1-9][0-9]*)$/.test(value)) {
    throw new SettlementMoneyError(code, message);
  }
  const minor = BigInt(value);
  if (minor > MAX_MINOR) throw new SettlementMoneyError(code, message);
  return minor;
}
export function settlementBalance(facts: SettlementFacts): SettlementBalance {
  const payable = parseMinor(facts.issuePayableMinor, 'INCONSISTENT_BALANCE');
  const issuePaid = parseMinor(facts.issuePaidMinor, 'INCONSISTENT_BALANCE');
  const expected = parseMinor(facts.expectedFinanceMinor, 'INCONSISTENT_BALANCE');
  const later = parseMinor(facts.laterNetMinor, 'INCONSISTENT_BALANCE');
  const partyPayable = payable - expected;
  const settled = issuePaid + later;
  if (expected > payable || settled > partyPayable) {
    throw new SettlementMoneyError('INCONSISTENT_BALANCE', 'This invoice balance requires review before payment.');
  }
  const due = partyPayable - settled;
  return {
    issuePayableMinor: payable.toString(), issuePaidMinor: issuePaid.toString(),
    expectedFinanceMinor: expected.toString(), laterNetMinor: later.toString(),
    partyPayableMinor: partyPayable.toString(), currentSettledMinor: settled.toString(),
    partyOutstandingMinor: due.toString(), totalUnallocatedMinor: (payable - settled).toString(),
    status: due === 0n ? 'SETTLED' : settled === 0n ? 'UNPAID' : 'PARTIALLY_PAID',
  };
}
/** Caller must obtain verified facts under the owning document lock before posting. */
export function reviewLaterPayment(facts: SettlementFacts, amountMinor: unknown): Readonly<{ before: SettlementBalance; after: SettlementBalance }> {
  const before = settlementBalance(facts);
  const amount = parseMinor(amountMinor, 'INVALID_AMOUNT');
  if (amount === 0n) throw new SettlementMoneyError('INVALID_AMOUNT', 'Enter a payment amount greater than zero.');
  if (amount > BigInt(before.partyOutstandingMinor)) {
    throw new SettlementMoneyError('OVERPAYMENT', 'Payment exceeds the current outstanding amount.');
  }
  const after = settlementBalance({ ...facts, laterNetMinor: (BigInt(before.laterNetMinor) + amount).toString() });
  return { before, after };
}
