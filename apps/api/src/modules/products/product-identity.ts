/** BE-05 US-001: approved product identity and exact unit conversion rules, without persistence or authorization. */
export class ProductInputError extends Error {
  readonly field: string;
  constructor(field: string, message: string) { super(message); this.field = field; this.name = 'ProductInputError'; }
}
function invalid(field: string, message: string): never { throw new ProductInputError(field, message); }
function text(value: unknown, field: string, max?: number): string {
  if (typeof value !== 'string') return invalid(field, 'Enter a valid value.');
  const trimmed = value.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed) || (max !== undefined && [...trimmed].length > max)) return invalid(field, 'Enter a valid value within the allowed length.');
  return trimmed;
}
export type MasterKind = 'brand' | 'group' | 'category' | 'tag' | 'unit';
export function masterName(kind: MasterKind, value: unknown) {
  const name = text(value, 'name', kind === 'unit' ? 80 : 120);
  return { name, nameKey: name.toLowerCase() };
}
export function itemCode(value: unknown) {
  const code = text(value, 'itemCode', 80);
  return { itemCode: code, itemCodeKey: code.toLowerCase() };
}
export function barcode(value: unknown) {
  if (value === null || value === undefined) return { barcode: null, barcodeKey: null };
  const code = text(value, 'barcode', 120);
  return { barcode: code, barcodeKey: code };
}
function record(value: unknown, field: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return invalid(field, 'Review the supplied details.');
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return invalid(field, 'Review the supplied details.');
  return value as Record<string, unknown>;
}
export function variantAttributes(value: unknown) {
  const attributes = record(value, 'attributes');
  const pairs = Object.entries(attributes);
  if (pairs.length > 10) return invalid('attributes', 'Use no more than ten variant attributes.');
  const normalized = new Map<string, string>();
  for (const [key, val] of pairs) {
    const name = text(key, 'attributes');
    if (normalized.has(name)) return invalid('attributes', 'Use each variant attribute only once.');
    normalized.set(name, text(val, 'attributes'));
  }
  const sorted = [...normalized].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  // Serialize sorted pairs explicitly so integer-like attribute names cannot change the key order.
  const attributeKey = '{' + sorted.map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',') + '}';
  if (new TextEncoder().encode(attributeKey).length > 2000) return invalid('attributes', 'Shorten the variant attribute names or values.');
  return { attributes: Object.fromEntries(sorted), attributeKey };
}
export function familyClassification(kind: unknown, serialized: unknown) {
  if (kind !== 'GOODS' && kind !== 'SERVICE') return invalid('kind', 'Choose goods or services.');
  if (typeof serialized !== 'boolean') return invalid('serialized', 'Choose whether serial tracking applies.');
  if (kind === 'SERVICE' && serialized) return invalid('serialized', 'Services do not use physical serial stock.');
  return { kind, serialized };
}
export function draftSkus(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return invalid('skus', 'Add at least one sellable item.');
  const attributes = new Set<string>(), codes = new Set<string>(), barcodes = new Set<string>();
  return value.map((entry: unknown) => {
    const x = record(entry, 'skus');
    if (['attributes', 'itemCode', 'active'].some(k => !Object.hasOwn(x, k)) || Object.keys(x).some(k => !['attributes', 'itemCode', 'barcode', 'active'].includes(k))) return invalid('skus', 'Review the item details.');
    if (typeof x.active !== 'boolean') return invalid('active', 'Choose an item status.');
    const a = variantAttributes(x.attributes), c = itemCode(x.itemCode), b = barcode(x.barcode);
    if (attributes.has(a.attributeKey)) return invalid('attributes', 'This variant combination is already included.');
    if (codes.has(c.itemCodeKey)) return invalid('itemCode', 'This item code is already included.');
    if (b.barcodeKey !== null && barcodes.has(b.barcodeKey)) return invalid('barcode', 'This barcode is already included.');
    attributes.add(a.attributeKey); codes.add(c.itemCodeKey); if (b.barcodeKey !== null) barcodes.add(b.barcodeKey);
    return { ...a, ...c, ...b, active: x.active };
  });
}
const MAX_INT64 = 9223372036854775807n;
const SCALE = 1000000n;
const MAX_SCALED_QUANTITY = 999999999999999999n;
function positiveInt64(value: unknown, field: string): bigint {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,18}$/.test(value) || BigInt(value) > MAX_INT64) return invalid(field, 'Enter a positive whole-number unit ratio.');
  return BigInt(value);
}
export function unitRatio(numerator: unknown, denominator: unknown) {
  const n = positiveInt64(numerator, 'numerator'), d = positiveInt64(denominator, 'denominator');
  let a = n, b = d;
  while (b !== 0n) { const r = a % b; a = b; b = r; }
  return { numerator: (n / a).toString(), denominator: (d / a).toString() };
}
export function baseQuantity(quantity: unknown, numerator: unknown, denominator: unknown, serialized: boolean): string {
  if (typeof quantity !== 'string' || !/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(quantity)) return invalid('quantity', 'Enter a quantity with up to six decimal places.');
  if (typeof serialized !== 'boolean') return invalid('serialized', 'Review the item tracking configuration.');
  const [whole, fraction = ''] = quantity.split('.');
  const scaled = BigInt(whole) * SCALE + BigInt(fraction.padEnd(6, '0'));
  const ratio = unitRatio(numerator, denominator);
  const top = scaled * BigInt(ratio.numerator), bottom = BigInt(ratio.denominator);
  if (top % bottom !== 0n) return invalid('quantity', 'This unit conversion cannot be represented exactly.');
  const result = top / bottom;
  if (result > MAX_SCALED_QUANTITY) return invalid('quantity', 'The converted quantity is too large.');
  if (serialized && result % SCALE !== 0n) return invalid('quantity', 'Serialized items require a whole base-unit quantity.');
  const decimal = (result % SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  return (result / SCALE).toString() + (decimal ? '.' + decimal : '');
}
/** Input matches must already have been obtained from the authorized, scoped owner query. */
export function exactScannerMatch<T extends { skuId: string }>(codeMatch: T | null, barcodeMatch: T | null) {
  if (codeMatch && barcodeMatch && codeMatch.skuId !== barcodeMatch.skuId) return { kind: 'AMBIGUOUS' as const, matches: [codeMatch, barcodeMatch] };
  const match = codeMatch ?? barcodeMatch;
  return match ? { kind: 'UNIQUE' as const, match } : { kind: 'NONE' as const };
}
