import {DirectoryControls} from '../../shared/DirectoryControls.tsx';
import type {DirectoryLimit} from '../../shared/DirectoryControls.tsx';
import {IssuedPayrollSummary} from './IssuedPayrollSummary.tsx';
import {DirectoryTable,RecordStatusBadge,DirectoryRecordName,DirectoryRowAction} from '../../shared/DirectoryTable.tsx';
import {DirectorySearchToolbar} from '../../shared/DirectorySearchToolbar.tsx';
import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {AuthMe,PayslipView,PayslipPage,AttendanceReportBranch} from '@beaha/contracts';
import {Alert,Busy,Title,ReadField,Pager,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {PAY,money,percent,periodLabel} from './payroll-api.ts';
import type {Period} from './payroll-api.ts';
import {displayBusinessDate,displayAttendanceTime} from './attendance-mark-api.ts';
import {payslipApi} from './payslip-api.ts';
import './attendance.css';
const can=(me:AuthMe,own:boolean)=>own?me.deliveredActions.includes(PAY.own)&&me.deliveredActions.includes('employees.portal.access'):me.deliveredActions.includes(PAY.view);
type Scope={branch:AttendanceReportBranch;p:Period;employeeId?:string;employeeName?:string};
type Props={me:AuthMe;onUnauthorized:()=>void};
function useLoad<T>(load:()=>Promise<T>,key:string,onUnauthorized:()=>void){
 const [revision,setRevision]=useState(0),[state,setState]=useState<{token:string;data:T|null;error:Notice|null;busy:boolean}>({token:'',data:null,error:null,busy:true});const token=key+'|'+revision;
 useEffect(()=>{let live=true;setState({token,data:null,error:null,busy:true});void load().then(data=>{if(live)setState({token,data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({token,data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[token]);
 return {...(state.token===token?state:{data:null,error:null,busy:true}),refresh:()=>setRevision(n=>n+1)};
}
function Slip({v}:{v:PayslipView}){const c=v.calculation;return <article className="workspace-card payslip-print"><header><h2>{v.companyName}</h2><p>Salary payslip · {periodLabel(v)}</p></header><div className="payslip-grid"><ReadField label="Employee" value={v.employeeName}/><ReadField label="Workplace" value={v.branchName}/><ReadField label="Eligible from" value={displayBusinessDate(v.eligibleFrom)}/><ReadField label="Eligible to" value={displayBusinessDate(v.eligibleTo)}/><ReadField label="Generated" value={new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date(v.generatedAt))+' · '+displayAttendanceTime(v.generatedAt)}/><ReadField label="Base monthly salary" value={money(c.baseMonthlyMinor)}/><ReadField label="Earned gross salary" value={money(c.grossMinor)}/><ReadField label="Working days" value={String(c.workingDays)}/><ReadField label="Present days" value={String(c.presentDays)}/><ReadField label="Absent days" value={String(c.absentDays)}/><ReadField label="Allowed absences" value={String(c.allowedAbsences)}/><ReadField label="Excess absences" value={String(c.excessAbsences)}/><ReadField label="Chargeable late days" value={String(c.lateDays)}/><ReadField label="Deduction percentage" value={percent(c.deductionBasisPoints)}/><ReadField label="Total deduction" value={money(c.deductionMinor)}/></div><div className="payslip-net"><span>Net payable salary</span><strong>{money(c.netMinor)}</strong></div><p className="workspace-note">Issued payroll record. This is not confirmation of salary payment.</p></article>;}
export function PayslipDetail(props:Props&{id:string;own:boolean;onBack:()=>void}){return can(props.me,props.own)?<Detail key={props.me.user.id+'|'+props.me.policyVersion+'|'+props.id+'|'+props.own} {...props}/>:<><Title title="Payslip access unavailable" back={props.onBack}/><p role="alert">You do not have access to this payslip.</p></>;}
function Detail({id,own,onBack,onUnauthorized}:Props&{id:string;own:boolean;onBack:()=>void}){
 const r=useLoad(()=>payslipApi.detail(id,own),id,onUnauthorized),[print,setPrint]=useState<PayslipView|null>(null),[printing,setPrinting]=useState(false),[error,setError]=useState<Notice|null>(null),[hidden,setHidden]=useState(false),live=useRef(true),pending=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const permitted=()=>document.documentElement.dataset.privateSuspended!=='true'&&document.visibilityState==='visible';
 async function prepare(){if(pending.current||!permitted())return;pending.current=true;setPrinting(true);setError(null);setPrint(null);try{const v=await payslipApi.detail(id,own);if(live.current){if(permitted())setPrint(v);else {setPrinting(false);setHidden(true);}}}catch(e){if(live.current){const n=notice(e);setError(n);setHidden(true);setPrinting(false);if(n.status===401)onUnauthorized();}}finally{pending.current=false;}}
 useEffect(()=>{if(!print)return;try{if(permitted())window.print();else setHidden(true);}catch(e){setError(notice(e));}finally{setPrint(null);setPrinting(false);}},[print]);
 const v=print??r.data;
 return <><Title title="Issued payslip" back={onBack}/><Alert value={error??r.error}/>{r.busy?<Busy/>:hidden||r.error?<button className="secondary-button" onClick={()=>{setHidden(false);setError(null);r.refresh();}}>Refresh payslip</button>:v?<><Slip v={v}/>{print&&createPortal(<div className="payslip-print-authorized" aria-hidden="true"><Slip v={print}/></div>,document.body)}<div className="admin-actions payslip-controls"><button className="primary-button" disabled={printing} onClick={()=>void prepare()}>{printing?'Checking access…':'Print / Save PDF'}</button></div></>:null}</>;
}
export function PayslipHistory(props:Props&{scope?:Scope;onBack:()=>void}){const own=!props.scope;return can(props.me,own)?<History key={props.me.user.id+'|'+props.me.policyVersion+'|'+(props.scope?props.scope.branch.id+'|'+props.scope.p.year+'|'+props.scope.p.month+'|'+(props.scope.employeeId??''):'own')} {...props}/>:<><Title title="Payslip access unavailable" back={props.onBack}/><p role="alert">Contact your administrator to review your payslip access.</p></>;}
function History({me,scope,onBack,onUnauthorized}:Props&{scope?:Scope;onBack:()=>void}){
 const preferenceKey=scope?'payslips:'+scope.branch.id+':'+scope.p.year+':'+scope.p.month+':'+(scope.employeeId??''):null;
 const [search,setSearch]=useViewPreference(preferenceKey?preferenceKey+':search':null,()=>''),[query,setQuery]=useViewPreference(preferenceKey?preferenceKey+':query':null,()=>''),[stack,setStack]=useState<(string|null)[]>([null]),[selected,setSelected]=useState<string|null>(null),[limit,setLimit]=useViewPreference<DirectoryLimit>(scope?'payslips:admin:limit':'payslips:own:limit',()=>25);
 const cursor=stack.at(-1)??null,r=useLoad<PayslipPage>(()=>scope?payslipApi.list(scope.branch.id,scope.p,{search:scope.employeeId?'':query,cursor,limit,employeeId:scope.employeeId,includeSummary:true}):payslipApi.own({cursor,limit}),query+'|'+(cursor??'')+'|'+limit,onUnauthorized);
 useActiveReadRefresh(!selected&&!r.busy,r.refresh);
 useDebouncedSearch(search,query,value=>{setQuery(value);setStack([null]);},!!scope&&!scope.employeeId&&!selected);
 if(selected)return <PayslipDetail me={me} id={selected} own={!scope} onBack={()=>setSelected(null)} onUnauthorized={onUnauthorized}/>;
 return <><Title title={scope?'Issued payslips':'My payslips'} subtitle={scope?(scope.employeeName?scope.employeeName+' · ':'')+scope.branch.name+' · '+periodLabel(scope.p):'Your issued salary records'} back={onBack}/>{scope&&<IssuedPayrollSummary summary={r.data?.issuedSummary} busy={r.busy} matching/>}<DirectorySearchToolbar showSearch={!!scope&&!scope.employeeId} value={search} onChange={setSearch} onCommit={()=>{if(search.trim()!==query){setQuery(search.trim());setStack([null]);}}}><DirectoryControls limit={limit} busy={r.busy} onLimit={v=>{setLimit(v);setStack([null]);}}/><button type="button" className="secondary-button" disabled={r.busy} onClick={()=>{setStack([null]);r.refresh();}}>Refresh payslips</button></DirectorySearchToolbar>{r.busy?<Busy/>:r.error?<><Alert value={r.error}/></>:r.data?.items.length?<DirectoryTable label="Issued payslip records" rows={r.data.items} columns={[
 {key:'name',label:scope?'Employee':'Period',primary:true,render:v=><DirectoryRecordName name={scope?v.employeeName:periodLabel(v)} avatar={!!scope} onOpen={()=>setSelected(v.id)}/>},
 {key:'workplace',label:'Workplace',render:v=>v.branchName},
 {key:'period',label:scope?'Period':'Company',render:v=>scope?periodLabel(v):v.companyName},
 {key:'net',label:'Net payable',numeric:true,render:v=>money(v.calculation.netMinor)},
 {key:'status',label:'Status',render:()=> <RecordStatusBadge label="Issued" tone="success"/>},
 {key:'actions',label:'Actions',render:v=><DirectoryRowAction label="View" onClick={()=>setSelected(v.id)}/>}
 ]}><Pager count={r.data.items.length} total={r.data.issuedSummary?.count} pageNumber={stack.length} busy={r.busy} previous={stack.length>1} next={!!r.data.nextCursor} onPrevious={()=>setStack(v=>v.slice(0,-1))} onNext={()=>r.data?.nextCursor&&setStack(v=>[...v,r.data!.nextCursor])}/></DirectoryTable>:<><section className="workspace-card admin-empty">No issued payslips available.</section>{stack.length>1&&<button type="button" className="secondary-button" onClick={()=>setStack(v=>v.slice(0,-1))}>Previous page</button>}</>}</>;
}
export function OwnPayslips({me,onUnauthorized,onNavigate}:Props&{onNavigate:(path:string)=>void}){return <main className="workspace-content enterprise-admin attendance-content payroll-content"><PayslipHistory me={me} onUnauthorized={onUnauthorized} onBack={()=>onNavigate('/employee-portal')}/></main>;}
