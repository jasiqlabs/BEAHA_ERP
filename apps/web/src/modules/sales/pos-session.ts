/** A transient POS cart belongs to the current authenticated actor and branch. */
export function posSessionKey(actorId:string,branchId:string,policyVersion:string){return JSON.stringify([actorId,branchId,policyVersion]);}
/** A saved operation is not a current grant. Preserve its record, but do not reopen a denied action. */
export function resumeCustomerCreation(canCreate:boolean,hasPending:()=>boolean){return canCreate&&hasPending();}
