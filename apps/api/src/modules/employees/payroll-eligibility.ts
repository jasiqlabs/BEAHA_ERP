/** BE03 owner: derive a contiguous system-eligibility interval from verified lifecycle facts.
 * Profile activity is not proof of legal employment; the payroll reviewer must confirm it. */
export type PayrollLifecycleEvent={date:string;branchId:string;event:'created'|'profile_updated'|'reassigned'|'status_changed';activeBefore?:boolean;activeAfter?:boolean};
export type PayrollEligibilityInput={branchId:string;dates:readonly string[];historyVerified:boolean;prior:{branchId:string;active:boolean}|null;events:readonly PayrollLifecycleEvent[]};
function monthDates(dates:readonly string[]){
 if(dates.length<28||dates.length>31||typeof dates[0]!=='string'||!/^\d{4}-\d{2}-01$/.test(dates[0]))return false;
 const start=Date.parse(dates[0]);if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==dates[0])return false;
 const next=new Date(start);next.setUTCMonth(next.getUTCMonth()+1);
 if((next.getTime()-start)/86400000!==dates.length)return false;
 return dates.every((d,i)=>new Date(start+i*86400000).toISOString().slice(0,10)===d);
}
export function payrollEligibleInterval(input:PayrollEligibilityInput):{eligibleFrom:string;eligibleTo:string}|null{
 if(!input.historyVerified||!input.branchId||!monthDates(input.dates)||input.events.length>64)return null;
 const dateSet=new Set(input.dates),byDay=new Map<string,PayrollLifecycleEvent[]>();let last='';
 for(const e of input.events){if(!dateSet.has(e.date)||e.date<last||!e.branchId||e.event==='reassigned')return null;last=e.date;const group=byDay.get(e.date)??[];group.push(e);byDay.set(e.date,group);}
 let branch=input.prior?.branchId??null,active=input.prior?.active??false,created=input.prior!==null,ended=false;const eligible:string[]=[];
 for(const date of input.dates){
  let activeDuring=active,changes=0;
  if(active&&branch!==input.branchId)return null;
  for(const event of byDay.get(date)??[]){
   if(event.event==='created'){if(created||branch!==null||active||++changes>1)return null;created=true;branch=event.branchId;active=true;}
   else if(event.event==='profile_updated'){if(!created||branch!==event.branchId)return null;}
   else if(event.event==='status_changed'){if(!created||branch!==event.branchId||event.activeBefore!==active||typeof event.activeAfter!=='boolean'||event.activeAfter===active||++changes>1)return null;active=event.activeAfter;}
   else return null;
   if(active&&branch!==input.branchId)return null;
   activeDuring=activeDuring||active;
  }
  if(activeDuring){if(ended)return null;eligible.push(date);}else if(eligible.length)ended=true;
 }
 return eligible.length?{eligibleFrom:eligible[0]!,eligibleTo:eligible[eligible.length-1]!}:null;
}
