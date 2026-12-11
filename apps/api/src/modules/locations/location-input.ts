/** BE-02 US-001: pure input shape checks. No persistence, authorization or legal activation. */
export type LocationType = 'BRANCH' | 'WAREHOUSE';
export class LocationInputError extends Error {
  readonly field: string;
  constructor(field: string, message: string) { super(message); this.name = 'LocationInputError'; this.field = field; }
}
function invalid(field: string, message: string): never { throw new LocationInputError(field, message); }
function fields(value: unknown, required: readonly string[], optional: readonly string[] = []): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid('request', 'Check the entered details.');
  const record = value as Record<string, unknown>;
  if (required.some(key => !Object.hasOwn(record, key)) || Object.keys(record).some(key => !required.includes(key) && !optional.includes(key))) return invalid('request', 'Check the entered details.');
  return record;
}
function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string') return invalid(field, 'Enter valid details.');
  const result = value.trim();
  if (!result || [...result].length > max || /[\u0000-\u001f\u007f]/u.test(result)) return invalid(field, 'Enter between 1 and '+max+' characters.');
  return result;
}
function address(value: unknown, field = 'address'): string | null {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return invalid(field, 'Enter a valid address.');
  const result = value.trim();
  if ([...result].length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(result)) return invalid(field, 'Enter an address of up to 500 characters.');
  return result || null;
}
function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return invalid(field, 'Refresh and try again.');
  return value.toLowerCase();
}
function revision(value: unknown, field = 'expectedVersion'): string {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) return invalid(field, 'Refresh the record before saving.');
  return value;
}
function locationType(value: unknown): LocationType {
  if (value !== 'BRANCH' && value !== 'WAREHOUSE') return invalid('type', 'Select branch or warehouse.');
  return value;
}
export function parseLocationCreate(input: unknown) {
  const x = fields(input, ['type','name','requestKey'], ['address']);
  return {type: locationType(x.type), name: text(x.name,'name',120), address: Object.hasOwn(x,'address') ? address(x.address) : null, requestKey: uuid(x.requestKey,'requestKey')};
}
export function parseLocationPatch(input: unknown) {
  const x = fields(input, ['expectedVersion','requestKey'], ['name','address']);
  if (!Object.hasOwn(x,'name') && !Object.hasOwn(x,'address')) return invalid('request', 'Enter at least one change.');
  return {expectedVersion: revision(x.expectedVersion), requestKey: uuid(x.requestKey,'requestKey'), ...(Object.hasOwn(x,'name') ? {name: text(x.name,'name',120)} : {}), ...(Object.hasOwn(x,'address') ? {address: address(x.address)} : {})};
}
/** Structural input validation only. Actual D04 lawful state/registration facts and activation remain server-gated. */
export function parseRegistrationInput(input: unknown, editing: boolean) {
  const x = fields(input, ['legalName','registeredAddress','stateCode','active','requestKey',...(editing ? ['expectedVersion'] : [])], ['gstin']);
  if (typeof x.stateCode !== 'string' || !/^[0-9]{2}$/.test(x.stateCode)) return invalid('stateCode','Select a valid registration state.');
  if (typeof x.active !== 'boolean') return invalid('active','Choose a valid registration status.');
  let gstin: string | null = null;
  if (x.gstin !== null && x.gstin !== undefined && x.gstin !== '') {
    if (typeof x.gstin !== 'string') return invalid('gstin','Enter valid registration details.');
    gstin = x.gstin.trim().toUpperCase();
    if (!/^[0-9]{2}[A-Z0-9]{13}$/.test(gstin) || gstin.slice(0,2) !== x.stateCode) return invalid('gstin','Enter a registration number matching the selected state.');
  }
  const registeredAddress = address(x.registeredAddress,'registeredAddress');
  if (!registeredAddress) return invalid('registeredAddress','Enter the registered address.');
  return {legalName:text(x.legalName,'legalName',160),registeredAddress,stateCode:x.stateCode,active:x.active,gstin,requestKey:uuid(x.requestKey,'requestKey'),...(editing ? {expectedVersion:revision(x.expectedVersion)} : {})};
}

/** Link or explicitly unlink a legal registration; authority and legal eligibility are checked by the receiving transaction. */
export function parseRegistrationLink(input: unknown) {
  const x = fields(input, ['registrationId','expectedVersion','requestKey']);
  return {registrationId: x.registrationId === null ? null : uuid(x.registrationId,'registrationId'), expectedVersion: revision(x.expectedVersion), requestKey: uuid(x.requestKey,'requestKey')};
}

/** Pure bounded query shape. Cursor authentication and scoped filtering are not performed here. */
export function parseDirectoryQuery(input: unknown, kind: 'locations' | 'registrations', allowSummary=false) {
  const x = fields(input, [], ['search','status','limit','cursor',...(kind === 'locations' ? ['type'] : []),...(allowSummary?['includeSummary','sort',...(kind==='locations'?['registrationLink','associatedLocationId']:['gstStatus','stateCode'])]:[])]);
  const limit = x.limit === undefined ? '25' : x.limit;
  if (typeof limit !== 'string' || !/^[1-9][0-9]?$/.test(limit) || Number(limit) > 50) return invalid('limit','Choose up to 50 records per page.');
  const max = kind === 'locations' ? 120 : 160;
  const search = x.search === undefined ? '' : x.search;
  if (typeof search !== 'string' || [...search].length > max || /[\u0000-\u001f\u007f]/u.test(search)) return invalid('search','Enter up to '+max+' characters to search.');
  const status = x.status;
  if (status !== undefined && status !== 'active' && status !== 'inactive') return invalid('status','Choose a valid status.');
  const cursor = x.cursor;
  if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(cursor))) return invalid('cursor','Refresh the list to continue.');
  if(x.includeSummary!==undefined&&x.includeSummary!=='true'&&x.includeSummary!=='false')return invalid('includeSummary','Choose a valid summary option.');
  if(x.sort!==undefined&&x.sort!=='asc'&&x.sort!=='desc')return invalid('sort','Choose a valid name sort order.');
  if(x.registrationLink!==undefined&&x.registrationLink!=='linked'&&x.registrationLink!=='unlinked')return invalid('registrationLink','Choose a valid registration link status.');
  if(x.gstStatus!==undefined&&x.gstStatus!=='configured'&&x.gstStatus!=='unconfigured')return invalid('gstStatus','Choose a valid GST status.');
  if(x.stateCode!==undefined&&(typeof x.stateCode!=='string'||!/^\d{2}$/.test(x.stateCode)))return invalid('stateCode','Enter a two-digit state code.');
  return {search: search.trim(), status, limit: Number(limit), cursor, ...(x.associatedLocationId!==undefined?{associatedLocationId:uuid(x.associatedLocationId,'associatedLocationId')}:{}), ...(x.registrationLink?{registrationLink:x.registrationLink}:{}), ...(x.gstStatus?{gstStatus:x.gstStatus}:{}), ...(typeof x.stateCode==='string'?{stateCode:x.stateCode}:{}), ...(x.sort==='desc'?{sort:'desc' as const}:{}), ...(x.includeSummary==='true'?{includeSummary:true}:{}), ...(kind === 'locations' && x.type !== undefined ? {type: locationType(x.type)} : {})};
}

/** Literal prefix for a parameterized LIKE expression with explicit ESCAPE '!'. */
export function locationNamePrefix(value: string): string {
  return value.replace(/[!%_]/g,'!$&')+'%';
}

// BW-01: one explicit service association; no permission, stock or registration fields.
export function parseLocationAssociation(input: unknown) {
  const x = fields(input, ['linked','expectedVersion','otherExpectedVersion','requestKey']);
  if (typeof x.linked !== 'boolean') return invalid('linked','Choose whether to link or unlink these locations.');
  return {linked:x.linked,expectedVersion:revision(x.expectedVersion),otherExpectedVersion:revision(x.otherExpectedVersion,'otherExpectedVersion'),requestKey:uuid(x.requestKey,'requestKey')};
}
export function associationPair(anchor:{id:string;type:LocationType;active:boolean},other:{id:string;type:LocationType;active:boolean},linked:boolean) {
  if(anchor.id===other.id||anchor.type===other.type) return invalid('otherLocation','Choose a different location of the opposite type.');
  if(linked&&(!anchor.active||!other.active)) return invalid('otherLocation','Choose two active locations to create an association.');
  return anchor.type==='BRANCH'?{branch_id:anchor.id,warehouse_id:other.id}:{branch_id:other.id,warehouse_id:anchor.id};
}
export function requireAssociationChange(current:boolean,linked:boolean) {
  if(current===linked) return invalid('linked',linked?'These locations are already linked. Refresh to review them.':'These locations are not linked. Refresh to review them.');
}
