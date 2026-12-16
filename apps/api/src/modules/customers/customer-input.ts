/** BE-06 owner input policy; application adapters map safe errors and enforce authorization. */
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
export function containsPattern(value: string): string {
  return '%' + value.replace(/[!%_]/g, '!$&') + '%';
}
/** Directory-only input. Caller must separately enforce directory view and current branch scope.
 * Cursor format is bounded here; its authenticity and query/scope binding belong to the delivered server adapter.
 */
export function parseCustomerDirectory(query: unknown) {
  const input = fields(query, ['locationId'], ['search', 'cursor', 'limit', 'includeSummary', 'createdPeriod', 'purchaseActivity', 'storeCredit']);
  const raw = input.search === undefined ? '' : input.search;
  if (typeof raw !== 'string' || [...raw].length > 120 || /[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(raw))
    return invalid('search', 'Enter up to 120 characters to search.');
  const search = raw.trim();
  let mobile: string | undefined;
  if (search) {
    try { mobile = normalizeCustomerMobile(search); }
    catch (error) { if (!(error instanceof CustomerInputError) || error.field !== 'mobile') throw error; }
  }
  const limit = input.limit === undefined ? '25' : input.limit;
  if (typeof limit !== 'string' || !/^[1-9][0-9]?$/.test(limit) || Number(limit) > 50)
    return invalid('limit', 'Choose up to 50 records per page.');
  const cursor = input.cursor;
  if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(cursor)))
    return invalid('cursor', 'Refresh the list to continue.');
  // Directory (customers.view) supports exact mobile or partial name/mobile digits; operational lookup stays exact mobile only.
  const mobileDigits = !mobile && /^[+0-9 -]{1,40}$/.test(search) ? search.replace(/[^0-9]/g, '') : '';
  const match = mobile
    ? { kind: 'exactMobile' as const, value: mobile }
    : search
      ? { kind: 'partial' as const, value: search, ...(mobileDigits ? { mobileDigits } : {}) }
      : { kind: 'all' as const };
  const includeSummary=input.includeSummary;
  if(includeSummary!==undefined&&includeSummary!=='true')return invalid('includeSummary','Choose valid customer filters.');
  const createdPeriod=input.createdPeriod,purchaseActivity=input.purchaseActivity,storeCredit=input.storeCredit;
  if(createdPeriod!==undefined&&createdPeriod!=='this_month'&&createdPeriod!=='last_month')return invalid('createdPeriod','Choose a valid date added filter.');
  if(purchaseActivity!==undefined&&purchaseActivity!=='purchased'&&purchaseActivity!=='not_purchased')return invalid('purchaseActivity','Choose a valid purchase activity filter.');
  if(storeCredit!==undefined&&storeCredit!=='positive'&&storeCredit!=='none')return invalid('storeCredit','Choose a valid store credit filter.');
  const directory=includeSummary!==undefined||createdPeriod!==undefined||purchaseActivity!==undefined||storeCredit!==undefined
    ?{includeSummary:includeSummary==='true',createdPeriod,purchaseActivity,storeCredit}:undefined;
  return { locationId: ref(input.locationId, 'locationId'), match, limit: Number(limit), cursor, ...(directory?{directory}:{}) };
}

function revision(value:unknown):string{
 if(typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>9223372036854775807n) return invalid('expectedVersion','Refresh the customer and try again.');
 return value;
}
export function parseCustomerDetail(query:unknown){
 const x=fields(query,['locationId']);return {locationId:ref(x.locationId,'locationId')};
}
export function parseCustomerEdit(body:unknown){
 const x=fields(body,['locationId','expectedVersion','requestKey'],['name','address']);
 if(!Object.hasOwn(x,'name')&&!Object.hasOwn(x,'address'))return invalid('request','Enter a name or address change.');
 return {locationId:ref(x.locationId,'locationId'),expectedVersion:revision(x.expectedVersion),requestKey:ref(x.requestKey,'requestKey'),...(Object.hasOwn(x,'name')?{name:customerName(x.name)}:{}),...(Object.hasOwn(x,'address')?{address:customerAddress(x.address)}:{})};
}
export function parseCustomerCorrection(body:unknown){
 const x=fields(body,['locationId','expectedVersion','requestKey','mobile']);
 return {locationId:ref(x.locationId,'locationId'),expectedVersion:revision(x.expectedVersion),requestKey:ref(x.requestKey,'requestKey'),mobile:normalizeCustomerMobile(x.mobile)};
}
