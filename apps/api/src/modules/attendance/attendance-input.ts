/** BE-04 US-001: strict settings/roster DTOs; authorization and persistence are service responsibilities. */
export class AttendanceInputError extends Error {
  readonly field: string;
  constructor(field: string, message: string) { super(message); this.field = field; this.name = 'AttendanceInputError'; }
}
function invalid(field: string, message: string): never { throw new AttendanceInputError(field, message); }
function fields(body: unknown, required: readonly string[], optional: readonly string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('request', 'Review the attendance details.');
  const record = body as Record<string, unknown>;
  if (required.some(k => !Object.hasOwn(record, k)) || Object.keys(record).some(k => !required.includes(k) && !optional.includes(k))) return invalid('request', 'Review the attendance details.');
  return record;
}
function ref(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return invalid(field, field === 'employeeId' ? 'Select a permitted employee.' : 'Refresh and try again.');
  return value.toLowerCase();
}
function revision(value: unknown): string {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(value) || BigInt(value) > 9223372036854775807n) return invalid('expectedVersion', 'Refresh the attendance details before saving.');
  return value;
}
function boolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') return invalid(field, 'Choose a valid option.');
  return value;
}
function numeric(value: unknown, field: string, min: number, max: number, scale: number, required: boolean): number | null {
  if (value === undefined || value === null) { if (required) return invalid(field, 'Enter valid workplace coordinates and radius.'); return null; }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || Number(value.toFixed(scale)) !== value) return invalid(field, field === 'radiusM' ? 'Enter a positive radius in metres, with up to two decimal places.' : 'Enter valid workplace coordinates, with up to six decimal places.');
  return Object.is(value, -0) ? 0 : value;
}
function time(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !/^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$/.test(value)) return invalid(field, 'Enter a valid local time.');
  return value.length === 5 ? value + ':00' : value;
}
export function attendanceDate(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value.startsWith('0000') || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) return invalid('businessDate', 'Select a valid working date.');
  return value;
}
export function parseAttendanceSettings(body: unknown) {
  const x = fields(body, ['geofenceEnabled', 'expectedVersion', 'requestKey'], ['latitude', 'longitude', 'radiusM', 'workStart']);
  const geofenceEnabled = boolean(x.geofenceEnabled, 'geofenceEnabled');
  return { geofenceEnabled,
    latitude: numeric(x.latitude, 'latitude', -90, 90, 6, geofenceEnabled),
    longitude: numeric(x.longitude, 'longitude', -180, 180, 6, geofenceEnabled),
    radiusM: numeric(x.radiusM, 'radiusM', 0.01, 9999999.99, 2, geofenceEnabled),
    workStart: time(x.workStart, 'workStart'), expectedVersion: revision(x.expectedVersion), requestKey: ref(x.requestKey, 'requestKey') };
}
export function parseAttendanceRoster(body: unknown) {
  const x = fields(body, ['employeeId', 'businessDate', 'scheduled', 'expectedVersion', 'requestKey'], ['startTime']);
  return { employeeId: ref(x.employeeId, 'employeeId'), businessDate: attendanceDate(x.businessDate), scheduled: boolean(x.scheduled, 'scheduled'),
    startTime: time(x.startTime, 'startTime'), expectedVersion: revision(x.expectedVersion), requestKey: ref(x.requestKey, 'requestKey') };
}
