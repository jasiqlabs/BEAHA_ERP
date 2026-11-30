/** BE-03 US-001: isolated DTO shape validation, not account eligibility or branch authorization. */
export class EmployeeInputError extends Error {
  readonly field: string;
  constructor(field: string, message: string) { super(message); this.field = field; this.name = 'EmployeeInputError'; }
}
function invalid(field: string, message: string): never { throw new EmployeeInputError(field, message); }
function fields(body: unknown, keys: readonly string[], optional:readonly string[]=[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('request', 'Review the employee details.');
  const record = body as Record<string, unknown>;
  if (keys.some(key => !Object.hasOwn(record, key)) || Object.keys(record).some(key => !keys.includes(key)&&!optional.includes(key))) return invalid('request', 'Review the employee details.');
  return record;
}
function reference(value: unknown, field: string, message: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return invalid(field, message);
  return value.toLowerCase();
}
function revision(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) return invalid('expectedVersion', 'Refresh the employee profile before saving.');
  return value;
}

export type SalarySettings={baseMonthlyMinor:string;deductionBasisPoints:number;workingStart:string;allowedAbsenceDays:number};
export function parseSalarySettings(value:unknown):SalarySettings{
 const x=fields(value,[],['baseMonthlyMinor','deductionBasisPoints','workingStart','allowedAbsenceDays']);
 const own=(key:string)=>Object.hasOwn(x,key)?x[key]:undefined;
 const base=own('baseMonthlyMinor'),rate=own('deductionBasisPoints'),start=own('workingStart'),days=own('allowedAbsenceDays');
 if(typeof base!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(base)||BigInt(base)>9223372036854775807n)throw new EmployeeInputError('baseMonthlyMinor','Enter a valid nonnegative monthly salary, with up to two decimal places.');
 if(typeof rate!=='number'||!Number.isInteger(rate)||rate<0||rate>10000)throw new EmployeeInputError('deductionBasisPoints','Enter a deduction percentage between 0 and 100, with up to two decimal places.');
 if(typeof start!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(start))throw new EmployeeInputError('workingStart','Enter a valid working start time.');
 if(typeof days!=='number'||!Number.isInteger(days)||days<0||days>31)throw new EmployeeInputError('allowedAbsenceDays','Enter a whole number of allowed absence days between 0 and 31.');
 return {baseMonthlyMinor:base,deductionBasisPoints:rate,workingStart:start,allowedAbsenceDays:days};
}

/** Existing account only. The receiving service must verify account eligibility and branch grants. */
export function parseEmployeeCreate(body: unknown) {
  const x = fields(body, ['userId', 'branchId', 'requestKey'],['salarySettings']);
  return {
    userId: reference(x.userId, 'userId', 'Select an eligible existing user account.'),
    branchId: reference(x.branchId, 'branchId', 'Select an assigned workplace.'),
    requestKey: reference(x.requestKey, 'requestKey', 'Refresh and try again.'),
    ...(Object.hasOwn(x,'salarySettings')?{salarySettings:parseSalarySettings(x.salarySettings)}:{}),
  };
}
/** Reassignment only; changing identity or lifecycle is not allowed through this DTO. */
export function parseEmployeePatch(body: unknown) {
  const x = fields(body, ['branchId', 'expectedVersion', 'requestKey'],['salarySettings']);
  return {
    branchId: reference(x.branchId, 'branchId', 'Select an assigned workplace.'),
    expectedVersion: revision(x.expectedVersion),
    requestKey: reference(x.requestKey, 'requestKey', 'Refresh and try again.'),
    ...(Object.hasOwn(x,'salarySettings')?{salarySettings:parseSalarySettings(x.salarySettings)}:{}),
  };
}

/** Status is profile-only; identity account/role mutations have their own owner. */
export function parseEmployeeStatus(body:unknown){
 const x=fields(body,['active','expectedVersion','requestKey']);
 if(typeof x.active!=='boolean')return invalid('active','Choose an employee profile status.');
 return {active:x.active,expectedVersion:revision(x.expectedVersion),requestKey:reference(x.requestKey,'requestKey','Refresh and try again.')};
}
