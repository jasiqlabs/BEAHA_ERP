/** BE-12 US-001: pure booking field validation, independent of storage and authorization.
 * Full DTO, identity/scope, photo staging and persistence belong to the owner integration.
 */
export class DeliveryInputError extends Error {
  readonly field: string;
  constructor(field: string, message: string) { super(message); this.name = 'DeliveryInputError'; this.field = field; }
}
function invalid(field: string, message: string): never { throw new DeliveryInputError(field, message); }
function text(value: unknown, field: string, label: string, max: number, multiline = false, optional = false): string | null {
  if (optional && (value === null || value === undefined)) return null;
  if (typeof value !== 'string') return invalid(field, 'Enter a valid ' + label + '.');
  const forbidden = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u : /[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u;
  if (forbidden.test(value)) return invalid(field, 'Enter a valid ' + label + '.');
  const normalized = (multiline ? value.replace(/\r\n?/g, '\n') : value).trim();
  if ([...normalized].length > max) return invalid(field, 'Enter a ' + label + ' of up to ' + max + ' characters.');
  if (!normalized) return optional ? null : invalid(field, 'Enter a ' + label + '.');
  return normalized;
}
export function deliveryTypeName(value: unknown): string { return text(value, 'name', 'delivery type name', 80)!; }
export function deliveryCustomerName(value: unknown): string { return text(value, 'customerName', 'customer name', 120)!; }
export function deliveryAddress(value: unknown): string { return text(value, 'address', 'delivery address', 500, true)!; }
export function deliveryInstructions(value: unknown): string | null { return text(value, 'instructions', 'delivery instruction', 1000, true, true); }
/** Calendar date, not an instant; no unapproved restriction against past dates. */
export function deliveryDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-'))
    return invalid('deliveryDate', 'Choose a valid delivery date.');
  const date = new Date(value + 'T00:00:00.000Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    return invalid('deliveryDate', 'Choose a valid delivery date.');
  return value;
}
