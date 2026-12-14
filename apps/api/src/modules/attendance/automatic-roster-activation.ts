import type {PayrollPolicy} from './payroll-policy.ts';

/** Only a future full business month may change the automatic calendar. */
export function automaticCalendarEditable(first:string,today:string){return first>today;}
export function canChangeAutomaticCalendar(first:string,today:string,previous:PayrollPolicy|null,next:PayrollPolicy){
 if(automaticCalendarEditable(first,today))return true;
 if(!previous?.automaticRoster)return next.automaticRoster!==true;
 return next.automaticRoster===true&&JSON.stringify(previous.weeklyOffDays)===JSON.stringify(next.weeklyOffDays)&&JSON.stringify(previous.holidays)===JSON.stringify(next.holidays);
}
