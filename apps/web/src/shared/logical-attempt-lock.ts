/** One in-flight request per original in-memory payload, across component remounts.
 * The server remains authoritative and owns durable idempotency. */
export class LogicalAttemptLock {
 private readonly active=new WeakSet<object>();
 acquire(payload:object){if(this.active.has(payload))return false;this.active.add(payload);return true;}
 release(payload:object){this.active.delete(payload);}
}
export function unresolvedFilterSelection(selected:string,options:readonly {id:string}[]){return selected!==''&&!options.some(o=>o.id===selected);}
