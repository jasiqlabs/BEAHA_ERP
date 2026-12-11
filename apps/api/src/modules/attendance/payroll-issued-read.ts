import type {Tx} from '../identity/public.ts';
export type PayslipRow={id:string;employee_id:string;branch_id:string;period_start:string;period_key:string;policy_version:string;eligible_from_key:string;eligible_to_key:string;company_name:string;employee_name:string;branch_name:string;base_monthly_minor:string;gross_minor:string;working_days:number;present_days:number;absent_days:number;allowed_absences:number;excess_absences:number;late_days:number;deduction_basis_points:number;deduction_minor:string;net_minor:string;generated_at:Date|string;name_key:string};
export function payslipRows(tx:Tx){return tx<PayslipRow>('attendance_payslip').select<PayslipRow[]>('id','employee_id','branch_id','policy_version','company_name','employee_name','branch_name','base_monthly_minor','gross_minor','working_days','present_days','absent_days','allowed_absences','excess_absences','late_days','deduction_basis_points','deduction_minor','net_minor','generated_at',tx.raw("to_char(period_start,'YYYY-MM-DD') AS period_key"),tx.raw("to_char(eligible_from,'YYYY-MM-DD') AS eligible_from_key"),tx.raw("to_char(eligible_to,'YYYY-MM-DD') AS eligible_to_key"),tx.raw('lower(employee_name) AS name_key'));}
export function issuedCalculation(r:PayslipRow){return {state:'READY' as const,baseMonthlyMinor:String(r.base_monthly_minor),grossMinor:String(r.gross_minor),workingDays:r.working_days,presentDays:r.present_days,absentDays:r.absent_days,allowedAbsences:r.allowed_absences,excessAbsences:r.excess_absences,lateDays:r.late_days,deductionBasisPoints:r.deduction_basis_points,deductionMinor:String(r.deduction_minor),netMinor:String(r.net_minor)};}
export function payslipView(r:PayslipRow){return {id:r.id,companyName:r.company_name,employeeName:r.employee_name,branchName:r.branch_name,year:Number(r.period_key.slice(0,4)),month:Number(r.period_key.slice(5,7)),eligibleFrom:r.eligible_from_key,eligibleTo:r.eligible_to_key,calculation:issuedCalculation(r),generatedAt:new Date(r.generated_at).toISOString()};}
/** Callers hold current authorized original branch scope. */
export function issuedForEmployee(tx:Tx,branchId:string,employeeId:string,period:string){return payslipRows(tx).where({branch_id:branchId,employee_id:employeeId,period_start:period}).first();}

/** Read-only totals for immutable issued records. Callers first authorize the original workplace. */
export async function issuedPayrollSummary(tx:Tx,branchId:string,period:string,searchPattern?:string,employeeId?:string){
 const q=tx('attendance_payslip').where({branch_id:branchId,period_start:period});
 if(searchPattern)q.whereRaw("lower(employee_name) LIKE lower(?) ESCAPE '!'",[searchPattern]);
 if(employeeId)q.where('employee_id',employeeId);
 const row=await q.select(tx.raw("count(*)::text AS count,coalesce(sum(gross_minor),0)::text AS gross,coalesce(sum(deduction_minor),0)::text AS deduction,coalesce(sum(net_minor),0)::text AS net")).first() as {count:string;gross:string;deduction:string;net:string}|undefined;
 if(!row)throw new Error('Issued payroll totals unavailable');
 const count=Number(row.count),decimal=/^(0|[1-9][0-9]{0,39})$/;
 if(!Number.isSafeInteger(count)||count<0||![row.gross,row.deduction,row.net].every(v=>decimal.test(v))||BigInt(row.gross)-BigInt(row.deduction)!==BigInt(row.net))throw new Error('Issued payroll totals invariant');
 return {count,grossMinor:row.gross,deductionMinor:row.deduction,netMinor:row.net};
}
