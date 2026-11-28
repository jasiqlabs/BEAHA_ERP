/** BE-06 US-001 independent input preparation; not an HTTP or persistence adapter. */
export class CustomerInputError extends Error {
  readonly field: string;
  constructor(field: string, message: string) { super(message); this.name = 'CustomerInputError'; this.field = field; }
}
function invalid(field: string, message: string): never { throw new CustomerInputError(field, message); }
function fields(value: unknown, required: readonly string[], optional: readonly string[] = []): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    return invalid('request', 'Review the customer details.');
  const input = value as Record<string, unknown>;
  if (required.some(key => !Object.hasOwn(input, key)) || Object.keys(input).some(key => !required.includes(key) && !optional.includes(key)))
    return invalid('request', 'Review the customer details.');
  return input;
}
function ref(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
    return invalid(field, field === 'locationId' ? 'Choose an assigned branch.' : 'Refresh and try again.');
  return value.toLowerCase();
}
/** India-first identity; exact lookup only, never infer country or truncate digits. */
export function normalizeCustomerMobile(value: unknown): string {
  if (typeof value === 'string' && /^[+0-9 -]{1,40}$/.test(value)) {
    const compact = value.replace(/[ -]/g, '');
    const mobile = /^[6-9][0-9]{9}$/.test(compact) ? '+91' + compact : compact;
    if (/^\+91[6-9][0-9]{9}$/.test(mobile)) return mobile;
  }
  return invalid('mobile', 'Enter a valid 10-digit Indian mobile number.');
}
function customerName(value: unknown): string {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(value))
    return invalid('name', 'Enter a valid customer name.');
  const name = value.trim();
  if (!name || [...name].length > 120) return invalid('name', 'Enter a customer name of up to 120 characters.');
  return name;
}
function customerAddress(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(value))
    return invalid('address', 'Enter a valid address.');
  const address = value.replace(/\r\n?/g, '\n').trim();
  if ([...address].length > 500) return invalid('address', 'Enter an address of up to 500 characters.');
  return address || null;
}
export function parseCustomerCreate(body: unknown) {
  const input = fields(body, ['name', 'mobile', 'locationId', 'requestKey'], ['address']);
  return { name: customerName(input.name), mobile: normalizeCustomerMobile(input.mobile), address: customerAddress(input.address), locationId: ref(input.locationId, 'locationId'), requestKey: ref(input.requestKey, 'requestKey') };
}
export function parseCustomerLookup(query: unknown) {
  const input = fields(query, ['mobile', 'locationId']);
  return { mobile: normalizeCustomerMobile(input.mobile), locationId: ref(input.locationId, 'locationId') };
}
