/** BE-01 / US-001. Operator-only application service; no HTTP route. */
import { randomUUID, createHash } from 'node:crypto';
import type { Knex } from 'knex';
import { validateBootstrapAdmin } from './bootstrap-input.ts';

export type BootstrapOutcome = 'INITIALIZED' | 'ALREADY_INITIALIZED';

/** Called only with the separately authorized operator database connection. */
export async function provisionProtectedAdministrator(
  db: Knex,
  name: unknown,
  mobile: unknown,
): Promise<BootstrapOutcome> {
  const admin = validateBootstrapAdmin(name, mobile);
  return db.transaction(async (trx) => {
    const guard = await trx('identity_security_guard').where({ id: 1 }).forUpdate().first();
    if (!guard) throw new Error('Identity setup is unavailable. Verify the database migrations.');
    if (guard.bootstrapped_at !== null) return 'ALREADY_INITIALIZED';
    const role = await trx('identity_roles').where({ template_key: 'master_admin', protected: true, active: true }).first();
    if (!role) throw new Error('Protected administrator role is missing. Verify the database migrations.');
    const id = randomUUID();
    await trx('identity_users').insert({
      id, display_name: admin.displayName, mobile_e164: admin.mobileE164, role_id: role.id, active: true,
    });
    const roleUpdated = await trx('identity_roles').where({ id: role.id })
      .update({ assignment_revision: trx.raw('assignment_revision + 1'), updated_at: trx.fn.now() });
    if (roleUpdated !== 1) throw new Error('Administrator assignment could not be confirmed.');
    const nextPolicyVersion = (BigInt(guard.policy_version) + 1n).toString();
    await trx('identity_audit').insert({
      id: randomUUID(), actor_id: null, event_key: 'identity.bootstrap',
      target_kind: 'user', target_id: id,
      changed_fields: JSON.stringify({ active: true, role: 'Master Admin', mobile: '******' + admin.mobileE164.slice(-4) }),
      policy_version: nextPolicyVersion,
      correlation_digest: createHash('sha256').update(randomUUID()).digest('hex'),
    });
    const affected = await trx('identity_security_guard').where({ id: 1 }).whereNull('bootstrapped_at')
      .update({ bootstrapped_at: trx.fn.now(), policy_version: trx.raw('policy_version + 1') });
    if (affected !== 1) throw new Error('Administrator setup could not be confirmed.');
    return 'INITIALIZED';
  });
}
