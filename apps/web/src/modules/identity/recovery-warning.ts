/** Only a generic tab-scoped uncertainty flag. No operation key, identity,
 * location, session credential or payload. This enforces safe denial of a
 * new logical change after interrupted recovery, not proof of a saved change. */
const key='beaha-change-unconfirmed';
export function createRecoveryWarning(storage?:Pick<Storage,'getItem'|'setItem'|'removeItem'>){
 let inherited=false,pending=false;
 const listeners=new Set<()=>void>();
 try{inherited=storage?.getItem(key)==='1';}catch{/* storage may be unavailable */}
 function sync(){try{if(inherited||pending)storage?.setItem(key,'1');else storage?.removeItem(key);}catch{/* memory safeguards remain */}for(const listen of listeners)listen();}
 return {
  hasInterrupted:()=>inherited,
  canStartNew:()=>!inherited,
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  setPending(value:boolean){pending=value;sync();},
  preserve(){if(pending)inherited=true;sync();},
  acknowledge(checked:boolean){if(!checked)return false;inherited=false;sync();return true;},
 };
}
function browserStorage(){try{return typeof window==='undefined'?undefined:window.sessionStorage;}catch{return undefined;}}
export const recoveryWarning=createRecoveryWarning(browserStorage());
