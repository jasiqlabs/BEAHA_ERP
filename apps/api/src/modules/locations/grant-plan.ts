export type ManageableLocation={id:string;active:boolean};
/** Compute only changes inside the reviewed manageable subset; never remove hidden grants. */
export function grantPlan(current:readonly string[],manageable:readonly ManageableLocation[],requested:readonly string[]){
 const allowed=new Map(manageable.map(x=>[x.id,x.active])),old=new Set(current),chosen=new Set(requested);
 if(requested.length>1000||chosen.size!==requested.length||requested.some(id=>!allowed.has(id)||(!allowed.get(id)&&!old.has(id))))return null;
 return {add:[...chosen].filter(id=>!old.has(id)).sort(),remove:[...old].filter(id=>allowed.has(id)&&!chosen.has(id)).sort()};
}
