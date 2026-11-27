import type { Knex } from 'knex';

/** Existing admitted-request path only, no worker. Max 100 deletions per invocation.
 * Security operational records expire independently from immutable audit/business history.
 * Actual retention settings must be reviewed before real data activation.
 */
export async function cleanupExpiredSecurityRecords(db:Knex):Promise<void>{
  await db.transaction(async tx=>{
    await tx.raw("SET LOCAL lock_timeout='250ms'");
    await tx.raw("SET LOCAL statement_timeout='2000ms'");
    await tx.raw("DELETE FROM identity_rate_windows w USING (SELECT scope_kind,scope_key,window_start FROM identity_rate_windows WHERE window_start<clock_timestamp()-interval '48 hours' ORDER BY window_start,scope_kind,scope_key LIMIT 25 FOR UPDATE SKIP LOCKED) old WHERE w.scope_kind=old.scope_kind AND w.scope_key=old.scope_key AND w.window_start=old.window_start");
    // Lock subject before challenge. One batch of expired rows, with explicit parent lock order.
    const candidates=await tx.raw("SELECT s.subject_key FROM identity_otp_subject s JOIN (SELECT DISTINCT subject_key FROM (SELECT subject_key FROM identity_otp_challenges WHERE expires_at<clock_timestamp()-interval '7 days' ORDER BY expires_at,id LIMIT 25) batch) wanted USING(subject_key) ORDER BY s.subject_key FOR UPDATE OF s SKIP LOCKED");
    const subjects=candidates.rows.map((r:{subject_key:Buffer})=>r.subject_key);
    if(subjects.length){
      const expired=await tx('identity_otp_challenges').whereIn('subject_key',subjects).where('expires_at','<',tx.raw("clock_timestamp()-interval '7 days'")).orderBy('expires_at').orderBy('id').limit(25).forUpdate().skipLocked().select('id');
      const ids=expired.map((r:{id:string})=>r.id);
      if(ids.length){
        await tx('identity_otp_subject').whereIn('subject_key',subjects).whereIn('current_challenge_id',ids).update({current_challenge_id:null});
        await tx('identity_otp_challenges').whereIn('id',ids).del();
      }
    }
    // No subject with active challenge or recent admission is removed.
    await tx.raw("DELETE FROM identity_otp_subject s USING (SELECT subject_key FROM identity_otp_subject candidate WHERE current_challenge_id IS NULL AND coalesce(last_requested_at,day_window_start)<clock_timestamp()-interval '7 days' AND NOT EXISTS(SELECT 1 FROM identity_otp_challenges c WHERE c.subject_key=candidate.subject_key) ORDER BY subject_key LIMIT 25 FOR UPDATE SKIP LOCKED) old WHERE s.subject_key=old.subject_key");
    await tx.raw("DELETE FROM identity_sessions s USING (SELECT token_digest FROM identity_sessions WHERE expires_at<clock_timestamp()-interval '7 days' ORDER BY expires_at,token_digest LIMIT 25 FOR UPDATE SKIP LOCKED) old WHERE s.token_digest=old.token_digest");
  });
}
