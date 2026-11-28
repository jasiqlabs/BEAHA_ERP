/** BE-04 US-001 decisions after the server has authorized and locked the owning branch. */
export function sameAttendanceVersion(current: string | null, expected: string): boolean {
  return (current ?? '0') === expected;
}
export type RosterChange =
  | { ok: true; startTime: string | null }
  | { ok: false; reason: 'STALE' | 'ELAPSED' | 'BRANCH_CHANGED' | 'START_REQUIRED' };
export function planRosterChange(input: {
  businessDate: string; today: string; branchId: string; reviewedBranchId: string; scheduled: boolean;
  startTime: string | null; workStart: string | null; expectedVersion: string;
  existing: { branchId: string; version: string } | null;
}): RosterChange {
  // All dates are validated ISO local dates. No client clock or inferred schedule.
  if (input.businessDate < input.today) return { ok: false, reason: 'ELAPSED' };
  if (input.reviewedBranchId !== input.branchId || (input.existing && input.existing.branchId !== input.branchId)) return { ok: false, reason: 'BRANCH_CHANGED' };
  if (!sameAttendanceVersion(input.existing?.version ?? null, input.expectedVersion)) return { ok: false, reason: 'STALE' };
  const startTime = input.scheduled ? input.startTime ?? input.workStart : null;
  if (input.scheduled && startTime === null) return { ok: false, reason: 'START_REQUIRED' };
  return { ok: true, startTime };
}
