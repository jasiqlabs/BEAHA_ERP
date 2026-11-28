import type {EmployeeSalarySettings} from '@beaha/contracts';
export type SalaryFields={salary:string;percentage:string;workingStart:string;days:string};
export const emptySalary=():SalaryFields=>({salary:'',percentage:'',workingStart:'',days:''});
export function decimalMinor(s:string):string|null{
 if(!/^(0|[1-9][0-9]{0,16})(\.[0-9]{1,2})?$/.test(s))return null;
 const [whole,frac='']=s.split('.'),n=BigInt(whole)*100n+BigInt(frac.padEnd(2,'0'));
 return n<=9223372036854775807n?n.toString():null;
}
export function minorDisplay(s:string){return (BigInt(s)/100n).toString()+'.'+(BigInt(s)%100n).toString().padStart(2,'0');}
export function salaryFields(s?:EmployeeSalarySettings|null):SalaryFields{return s?{salary:minorDisplay(s.baseMonthlyMinor),percentage:minorDisplay(String(s.deductionBasisPoints)),workingStart:s.workingStart,days:String(s.allowedAbsenceDays)}:emptySalary();}
export function salaryPayload(f:SalaryFields):{value:EmployeeSalarySettings}|{field:string;message:string}{
 const salary=decimalMinor(f.salary),percent=decimalMinor(f.percentage);
 if(salary===null)return {field:'baseMonthlyMinor',message:'Enter a valid monthly salary with up to two decimal places.'};
 if(percent===null||BigInt(percent)>10000n)return {field:'deductionBasisPoints',message:'Enter a deduction percentage between 0 and 100.'};
 if(!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(f.workingStart))return {field:'workingStart',message:'Enter a valid working start time.'};
 if(!/^(0|[1-9][0-9]?)$/.test(f.days)||Number(f.days)>31)return {field:'allowedAbsenceDays',message:'Enter whole allowed absence days between 0 and 31.'};
 return {value:{baseMonthlyMinor:salary,deductionBasisPoints:Number(percent),workingStart:f.workingStart,allowedAbsenceDays:Number(f.days)}};
}
