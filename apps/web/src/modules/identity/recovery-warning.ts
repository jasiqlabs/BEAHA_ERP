/** Only a generic tab-scoped uncertainty flag. No operation key, identity,
 * location, session credential or payload. It never proves a saved change. */
const key='beaha-change-unconfirmed';
export function createRecoveryWarning(storage?:Pick<Storage,'getItem'|'setItem'|'removeItem'>){
 let inherited=false,pending=false;
 try{inherited=storage?.getItem(key)==='1';}catch{/* storage may be unavailable */}
 function sync(){try{if(inherited||pending)storage?.setItem(key,'1');else storage?.removeItem(key);}catch{/* memory safeguards remain */}}
 return {hasInterrupted:()=>inherited,setPending(value:boolean){pending=value;sync();},preserve(){if(pending)inherited=true;sync();},dismiss(){inherited=false;sync();}};
}
function browserStorage(){try{return typeof window==='undefined'?undefined:window.sessionStorage;}catch{return undefined;}}
export const recoveryWarning=createRecoveryWarning(browserStorage());
