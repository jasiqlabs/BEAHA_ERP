/** BE-01 / US-001: validate protected administrator operator input.
 * No I/O, no account creation, no logging; persistence must use the locked bootstrap transaction.
 */
export type BootstrapAdmin = Readonly<{ displayName: string; mobileE164: string }>;

export class BootstrapInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BootstrapInputError';
  }
}

export function validateBootstrapAdmin(name: unknown, mobile: unknown): BootstrapAdmin {
  if (typeof name !== 'string') throw new BootstrapInputError('Enter the administrator name.');
  const displayName = name.trim();
  if ([...displayName].length < 1 || [...displayName].length > 120 || /[\u0000-\u001f\u007f]/u.test(displayName)) {
    throw new BootstrapInputError('Enter an administrator name of 1 to 120 characters without control characters.');
  }
  if (typeof mobile !== 'string' || !/^[+0-9 ()-]+$/u.test(mobile)) {
    throw new BootstrapInputError('Enter a valid Indian mobile number.');
  }
  const compact = mobile.replace(/[ ()-]/g, '');
  const mobileE164 = /^[6-9][0-9]{9}$/.test(compact) ? "+91" + compact : compact;
  if (!/^\+91[6-9][0-9]{9}$/.test(mobileE164)) {
    throw new BootstrapInputError('Enter a valid Indian mobile number.');
  }
  return Object.freeze({ displayName, mobileE164 });
}
