import {Fragment,useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ViewPreferences} from '../shared/view-preferences.tsx';
import {subscribeWorkspaceHint,notifyLocalWorkspace,setWorkspaceLiveConnected} from '../shared/workspace-invalidation.ts';
import {connectPolicyStream} from '../shared/policy-stream.ts';
import type {AuthMe,LocationOption} from '@beaha/contracts';
import {AuthScreen} from '../modules/identity/AuthScreen.tsx';
import {OwnPayslips} from '../modules/attendance/Payslips.tsx';
import {PayrollManagement} from '../modules/attendance/PayrollManagement.tsx';
import {AttendanceSetup} from '../modules/attendance/AttendanceSetup.tsx';
import {AttendanceMark,AttendancePortalSummary} from '../modules/attendance/AttendanceMark.tsx';
import {AttendanceHistory} from '../modules/attendance/AttendanceHistory.tsx';
import {AuthLayout} from '../modules/identity/AuthLayout.tsx';
import {LoadingState,LoadingLabel} from '../shared/Loading.tsx';
import {authApi} from '../modules/identity/auth-api.ts';
import {Workspace,readAppearance,applyAppearance} from '../modules/identity/Workspace.tsx';
import type {Appearance} from '../modules/identity/Workspace.tsx';
import {RequestFault} from '../shared/api.ts';
import {RoleManagement} from '../modules/identity/RoleManagement.tsx';
import {clearLogicalOperations,retainLogicalOperations,confirmDraftLeave,workingLocationChangeBlocked,canAutoSelectWorkingLocation} from '../modules/identity/AdminShared.tsx';
import {UserManagement} from '../modules/identity/UserManagement.tsx';
import {WorkingLocation,WorkingLocationDialog} from '../modules/locations/WorkingLocation.tsx';
import {clearWorkingLocationPreference,readWorkingLocationPreference,rememberWorkingLocation,confirmedWorkingLocation} from '../shared/working-location-preference.ts';
import {locationApi} from '../modules/locations/location-api.ts';
import {workspaceLanding,locationReturnPath} from '../modules/identity/workspace-navigation.ts';
import {LocationManagement} from '../modules/locations/LocationManagement.tsx';
import {EmployeePortal} from '../modules/employees/EmployeePortal.tsx';
import {ProductTaxManagement} from '../modules/products/ProductTaxManagement.tsx';
import {CustomerManagement} from '../modules/customers/CustomerManagement.tsx';
import {DeliveryManagement} from '../modules/delivery/DeliveryManagement.tsx';
import {FinanceProviders} from '../modules/finance-do/FinanceProviders.tsx';
import {FinanceCashierLauncher} from '../modules/finance-do/FinanceCashierDialog.tsx';
import {financeCashierApi} from '../modules/finance-do/finance-cashier-api.ts';
import {FinanceCompletionStatus} from '../modules/finance-do/FinanceCompletionStatus.tsx';
import {EstimateManagement} from '../modules/estimates/EstimateManagement.tsx';
import {LeadManagement} from '../modules/leads/LeadManagement.tsx';
import {ComplaintManagement} from '../modules/complaints/ComplaintManagement.tsx';
import {ReportManagement} from '../modules/reporting/ReportManagement.tsx';
import {JournalManagement} from '../modules/journals/JournalManagement.tsx';
import {PurchaseReturnHistory} from '../modules/purchase-returns/PurchaseReturnHistory.tsx';
import {PurchaseReturnManagement} from '../modules/purchase-returns/PurchaseReturnManagement.tsx';
import {SalesReturnManagement} from '../modules/sales-returns/SalesReturnManagement.tsx';
import {SalesReturnHistory} from '../modules/sales-returns/SalesReturnHistory.tsx';
import {SalesRegister} from '../modules/sales/SalesRegister.tsx';
import {PosManagement} from '../modules/sales/PosManagement.tsx';
import {BillingManagement} from '../modules/sales/BillingManagement.tsx';
import {WalletManagement} from '../modules/wallet/WalletManagement.tsx';
import {DiscountManagement} from '../modules/discounts/DiscountManagement.tsx';
import {TransferManagement} from '../modules/stock-transfers/TransferManagement.tsx';
import {PurchaseManagement} from '../modules/purchases/PurchaseManagement.tsx';
import {InventoryManagement} from '../modules/inventory/InventoryManagement.tsx';
import {ProductCatalog} from '../modules/products/ProductCatalog.tsx';
import {ProductManagement} from '../modules/products/ProductManagement.tsx';
import {EmployeeManagement} from '../modules/employees/EmployeeManagement.tsx';

type Screen='checking'|'login'|'private'|'expired'|'unavailable'|'logout';
const logoutPendingKey='beaha-logout-pending';
// Tab-scoped boolean only: never store account data, credentials or session tokens.
function logoutPending(){
  try{return sessionStorage.getItem(logoutPendingKey)==='1';}catch{return history.state?.beahaLogoutPending===true;}
}
function rememberLogoutPending(){
  try{sessionStorage.setItem(logoutPendingKey,'1');}catch{/* history fallback */}
  history.replaceState({beahaLogoutPending:true},'','/login');
}
function clearLogoutPending(){
  try{sessionStorage.removeItem(logoutPendingKey);}catch{/* history fallback */}
  history.replaceState(null,'','/login');
}
function initialRoute(){return location.pathname==='/'||location.pathname==='/login'||location.pathname==='/verify'?'/home':location.pathname;}
export function App(){
  const [me,setMe]=useState<AuthMe|null>(null),[screen,setScreen]=useState<Screen>('checking'),[path,setPath]=useState(initialRoute);
  const [locationDialog,setLocationDialog]=useState(false),locationDialogOpen=useRef(false),locationNeedsReview=useRef<string|null>(null);
  const [checkedContext,setCheckedContext]=useState('');
  function showLocationDialog(){locationDialogOpen.current=true;setLocationDialog(true);}
  function closeLocationDialog(){locationDialogOpen.current=false;setLocationDialog(false);}
  const [workingLocation,setWorkingLocation]=useState<{actor:string;policyVersion:string;option:LocationOption;fixed:boolean}|null>(null);
  const [appearance,setAppearance]=useState<Appearance>(readAppearance),[working,setWorking]=useState(false);
  const sequence=useRef(0),active=useRef(false),loggingOut=useRef(logoutPending()),csrf=useRef('');
  const lastInteractive=useRef(0),refreshing=useRef(false),policyStreamReady=useRef(false);
  const returnFromLocation=useRef<{actor:string;policyVersion:string;path:string}|null>(null);
  const currentPath=useRef(path);currentPath.current=path;
  // Non-sensitive browser history position; no actor, location, record or draft payload.
  const navMarker=useRef(Math.random().toString(36).slice(2)),navIndex=useRef(0),returningIndex=useRef<number|null>(null);
  function navState(){return {beahaNavigation:navMarker.current,beahaPosition:navIndex.current};}
  function suspend(){document.documentElement.dataset.privateSuspended='true';}
  function reveal(){delete document.documentElement.dataset.privateSuspended;}
  const verifiedSequence=useRef(-1),verifiedActor=useRef('');
  // Reveal private data only after the authorized React tree has committed.
  useLayoutEffect(()=>{
    if(screen!=='private'){reveal();return;}
    if(me&&active.current&&!loggingOut.current&&!refreshing.current&&verifiedSequence.current===sequence.current&&document.visibilityState!=='hidden')reveal();
  },[me,screen]);
  const refresh=useCallback(async(interactive=false,hide=true)=>{
    if(loggingOut.current||(!hide&&refreshing.current))return;
    refreshing.current=true;const id=++sequence.current;
    if(hide){suspend();if(!active.current){setMe(null);setScreen('checking');}}
    try{
      const current=await authApi.me(interactive);
      if(id!==sequence.current||loggingOut.current)return;
      const identity=current.user.id+':'+current.policyVersion;
      if(verifiedActor.current!==identity){suspend();closeLocationDialog();if(verifiedActor.current&&!verifiedActor.current.startsWith(current.user.id+':')){clearWorkingLocationPreference();locationNeedsReview.current=null;setWorkingLocation(null);}}
      verifiedActor.current=identity;verifiedSequence.current=id;
      retainLogicalOperations(current.user.id,current.deliveredActions);setMe(current);active.current=true;csrf.current=current.csrfToken;
      if(interactive)lastInteractive.current=Date.now();
      setScreen('private');
    }catch(e){
      if(id!==sequence.current||loggingOut.current)return;
      const wasActive=active.current;suspend();active.current=false;verifiedActor.current='';setWorkingLocation(null);setMe(null);csrf.current='';
      if(e instanceof RequestFault&&e.status===401){clearWorkingLocationPreference();closeLocationDialog();clearLogicalOperations();setScreen(wasActive?'expired':'login');history.replaceState(null,'','/login');}
      else setScreen('unavailable');
    }finally{if(id===sequence.current)refreshing.current=false;}
  },[]);
  useEffect(()=>{applyAppearance(appearance);},[appearance]);
  useEffect(()=>{
    if(loggingOut.current){clearWorkingLocationPreference();setScreen('logout');}else{history.replaceState(navState(),'',location.href);void refresh();}
    function restore(force=false){
      if(logoutPending()){
        clearWorkingLocationPreference();closeLocationDialog();loggingOut.current=true;active.current=false;++sequence.current;refreshing.current=false;
        suspend();verifiedActor.current='';clearLogicalOperations();setWorkingLocation(null);setMe(null);csrf.current='';setScreen('logout');
        return;
      }
      if(loggingOut.current||!active.current)return;
      // Focus and visibility can arrive together. Coalesce only an already masked access check.
      if(!force&&refreshing.current&&document.documentElement.dataset.privateSuspended==='true')return;
      void refresh(false,true);
    }
    function hidden(){if(document.visibilityState==='hidden'&&active.current){suspend();++sequence.current;refreshing.current=false;}else if(document.visibilityState==='visible'&&active.current)restore();}
    function pagehide(){if(active.current){suspend();++sequence.current;refreshing.current=false;}}
    function pageshow(e:PageTransitionEvent){if(e.persisted)restore(true);}
    const focusRestore=()=>restore(),onlineRestore=()=>restore(true);
    function pop(){
      if(loggingOut.current){rememberLogoutPending();return;}
      const target=initialRoute(),state=history.state;
      const index=state?.beahaNavigation===navMarker.current&&Number.isSafeInteger(state.beahaPosition)?state.beahaPosition as number:null;
      if(returningIndex.current!==null){const expected=returningIndex.current;returningIndex.current=null;if(index===expected){restore(true);return;}}
      if(active.current&&target!==currentPath.current&&!confirmDraftLeave()){
        if(index!==null&&index!==navIndex.current){returningIndex.current=navIndex.current;history.go(navIndex.current-index);}
        else{navMarker.current=Math.random().toString(36).slice(2);navIndex.current=0;history.pushState(navState(),'',currentPath.current);restore(true);}
        return;
      }
      if(index!==null)navIndex.current=index;
      else if(active.current){navMarker.current=Math.random().toString(36).slice(2);navIndex.current=0;history.replaceState(navState(),'',location.href);}
      closeLocationDialog();returnFromLocation.current=null;currentPath.current=target;setPath(target);restore(true);
    }
    function interactive(e:Event){
      if(e.isTrusted&&active.current&&!loggingOut.current&&Date.now()-lastInteractive.current>=60000){lastInteractive.current=Date.now();void refresh(true,false);}
    }
    // Local and remote changes send only a hint. Auth/me remains authority.
    // Defer until the confirmed mutation callback has completed its navigation.
    const unsubscribe=subscribeWorkspaceHint(hint=>{if(hint==='policy')queueMicrotask(()=>{if(active.current&&!loggingOut.current&&document.visibilityState==='visible'&&navigator.onLine!==false)restore(true);});});
    // Bounded active-tab fallback; a read-only check never extends session idle time.
    const policyTimer=window.setInterval(()=>{if(!policyStreamReady.current&&active.current&&!loggingOut.current&&!refreshing.current&&document.visibilityState==='visible'&&navigator.onLine!==false)void refresh(false,false);},30000);
    // Reconnect is another access-validation boundary. No activity credit is granted.
    window.addEventListener('online',onlineRestore);window.addEventListener('focus',focusRestore);window.addEventListener('pageshow',pageshow);window.addEventListener('pagehide',pagehide);window.addEventListener('popstate',pop);
    document.addEventListener('visibilitychange',hidden);window.addEventListener('pointerdown',interactive);window.addEventListener('keydown',interactive);
    return ()=>{unsubscribe();window.clearInterval(policyTimer);window.removeEventListener('online',onlineRestore);window.removeEventListener('focus',focusRestore);window.removeEventListener('pageshow',pageshow);window.removeEventListener('pagehide',pagehide);window.removeEventListener('popstate',pop);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pointerdown',interactive);window.removeEventListener('keydown',interactive);};
  },[refresh]);
  const streamActor=screen==='private'?me?.user.id:undefined;
  const contextPolicy=screen==='private'&&me?.deliveredActions.includes('locations.context')?me.policyVersion:undefined;
  // Revalidate the same prior location after policy changes; never fall back
  // silently to a different branch/warehouse after revocation.
  useEffect(()=>{
    if(!streamActor||!contextPolicy||path==='/working-location')return;
    const identity=streamActor+':'+contextPolicy;
    if(workingLocation?.actor===streamActor&&workingLocation.policyVersion===contextPolicy){setCheckedContext(identity);return;}
    if(locationNeedsReview.current===streamActor){setCheckedContext(identity);return;}
    let alive=true;
    const prior=workingLocation?.actor===streamActor?workingLocation.option.id:undefined;
    const preferred=prior??readWorkingLocationPreference(streamActor);
    const current=()=>alive&&active.current&&!loggingOut.current&&verifiedActor.current===identity&&currentPath.current!=='/working-location';
    void locationApi.context(preferred).then(v=>{
      if(!current())return;
      const option=confirmedWorkingLocation(v,contextPolicy,preferred);
      if(!option){if(preferred){locationNeedsReview.current=streamActor;clearWorkingLocationPreference();}return;}
      // Revalidating the same prior location never relocates an operation.
      if(prior||canAutoSelectWorkingLocation()){
        setWorkingLocation(old=>old===workingLocation?{actor:streamActor,policyVersion:contextPolicy,option,fixed:v.fixed}:old);
      }
    }).catch(e=>{
      if(!current())return;
      if(e instanceof RequestFault&&e.status===401){void refresh(false,true);return;}
      if(preferred&&e instanceof RequestFault&&(e.status===403||e.status===404)){locationNeedsReview.current=streamActor;clearWorkingLocationPreference();if(prior)clearLogicalOperations();}
    }).finally(()=>{if(current())setCheckedContext(identity);});
    return()=>{alive=false;};
  },[streamActor,contextPolicy,path==='/working-location',workingLocation,refresh]);
  useEffect(()=>{
    if(streamActor&&contextPolicy&&workingLocation&&workingLocation.actor===streamActor&&workingLocation.policyVersion===contextPolicy)rememberWorkingLocation(streamActor,workingLocation.option.id);
  },[streamActor,contextPolicy,workingLocation]);
  useEffect(()=>{
    if(!streamActor)return;
    let disposed=false;
    const recheck=()=>{if(!disposed&&active.current&&!loggingOut.current&&document.visibilityState==='visible'&&navigator.onLine!==false)void refresh(false,true);};
    const stop=connectPolicyStream({onReady(reconnect){policyStreamReady.current=true;setWorkspaceLiveConnected(true);if(reconnect)recheck();notifyLocalWorkspace('read');},onLost(){policyStreamReady.current=false;setWorkspaceLiveConnected(false);},onRecheck(){policyStreamReady.current=false;setWorkspaceLiveConnected(false);recheck();},onRead(){if(!disposed&&active.current&&!loggingOut.current)notifyLocalWorkspace('read');}});
    return ()=>{disposed=true;policyStreamReady.current=false;setWorkspaceLiveConnected(false);stop();};
  },[streamActor,refresh]);
  function authenticated(current:AuthMe){
    closeLocationDialog();locationNeedsReview.current=null;setCheckedContext('');readWorkingLocationPreference(current.user.id);
    setWorkingLocation(null);
    clearLogicalOperations();
    ++sequence.current;verifiedSequence.current=sequence.current;verifiedActor.current=current.user.id+':'+current.policyVersion;refreshing.current=false;loggingOut.current=false;active.current=true;csrf.current=current.csrfToken;lastInteractive.current=Date.now();
    const landing=workspaceLanding(current.navigation,current.deliveredActions);
    returnFromLocation.current=null;returningIndex.current=null;navMarker.current=Math.random().toString(36).slice(2);navIndex.current=0;setMe(current);currentPath.current=landing;setPath(landing);history.replaceState(navState(),'',landing);setScreen('private');
  }
  function navigate(to:string){
    if(loggingOut.current||to===currentPath.current)return;
    if(to==='/working-location'&&me?.deliveredActions.includes('locations.context')){showLocationDialog();return;}
    if(!confirmDraftLeave())return;
    closeLocationDialog();
    if(to==='/working-location'&&me)returnFromLocation.current={actor:me.user.id,policyVersion:me.policyVersion,path:locationReturnPath(path,me.navigation,me.deliveredActions)};
    else returnFromLocation.current=null;
    currentPath.current=to;setPath(to);navIndex.current++;history.pushState(navState(),'',to);void refresh(true,true);
  }
  function selectLocation(option:LocationOption,policyVersion:string,fixed:boolean):boolean{
    if(!me||!active.current||loggingOut.current||document.documentElement.dataset.privateSuspended==='true'||verifiedActor.current!==me.user.id+':'+policyVersion||me.policyVersion!==policyVersion||!me.deliveredActions.includes('locations.context'))return false;
    const previous=workingLocation?.actor===me.user.id&&workingLocation.policyVersion===policyVersion?workingLocation.option:undefined;
    if(workingLocationChangeBlocked(previous?.id,option.id)||((previous?.id!==option.id||currentPath.current==='/working-location')&&!confirmDraftLeave()))return false;
    const next=currentPath.current==='/working-location'?locationReturnPath(returnFromLocation.current?.path??'/home',me.navigation,me.deliveredActions):previous?.id===option.id?currentPath.current:locationReturnPath(currentPath.current,me.navigation,me.deliveredActions);
    locationNeedsReview.current=null;setCheckedContext(me.user.id+':'+policyVersion);setWorkingLocation({actor:me.user.id,policyVersion,option,fixed});closeLocationDialog();returnFromLocation.current=null;
    if(next!==currentPath.current){currentPath.current=next;setPath(next);navIndex.current++;history.pushState(navState(),'',next);}
    // Refresh the authoritative menu once per actual scope switch. A branch choice is not a role grant.
    if(previous?.id!==option.id)void refresh(false,true);
    return true;
  }
  async function signOut(){
    closeLocationDialog();clearWorkingLocationPreference();locationNeedsReview.current=null;setCheckedContext('');
    returnFromLocation.current=null;setWorkingLocation(null);
    if(working)return;
    clearLogicalOperations();
    suspend();verifiedActor.current='';loggingOut.current=true;active.current=false;++sequence.current;refreshing.current=false;setMe(null);setScreen('logout');setWorking(true);
    // Preserve logout uncertainty across Back/reload until the server confirms it.
    rememberLogoutPending();
    try{
      if(!csrf.current){try{csrf.current=(await authApi.me()).csrfToken;}catch(e){if(!(e instanceof RequestFault&&e.status===401))throw e;}}
      await authApi.logout(csrf.current);
      csrf.current='';clearLogoutPending();loggingOut.current=false;setPath('/home');setScreen('login');
    }catch(e){
      if(e instanceof RequestFault&&e.status===403)csrf.current='';
      setScreen('logout');
    }finally{setWorking(false);}
  }
  const unauthorized=useCallback(()=>{if(loggingOut.current)return;clearWorkingLocationPreference();closeLocationDialog();suspend();verifiedActor.current='';setWorkingLocation(null);clearLogicalOperations();++sequence.current;refreshing.current=false;active.current=false;setMe(null);csrf.current='';setScreen('expired');history.replaceState(null,'','/login');},[]);
  function invalidateLocation(){closeLocationDialog();/* A failed candidate or changed policy does not prove the prior grant was revoked. Keep its identity for authoritative revalidation and preserve pending-operation recovery until actual denial. */if(workingLocation){setCheckedContext('');setWorkingLocation(old=>old?{...old,policyVersion:''}:null);}void refresh(false,true);}
  if(screen==='private'&&me){const returnTo=returnFromLocation.current;const returnPath=returnTo?.actor===me.user.id&&returnTo.policyVersion===me.policyVersion?locationReturnPath(returnTo.path,me.navigation,me.deliveredActions):'/home';const currentLocation=workingLocation?.actor===me.user.id&&workingLocation.policyVersion===me.policyVersion?workingLocation.option:undefined;return <><ViewPreferences key={JSON.stringify([me.user.id,me.policyVersion])} scope={currentLocation?.id??''}><Workspace key={me.user.id+':'+me.policyVersion} me={me} path={path} appearance={appearance} onAppearance={setAppearance} onNavigate={navigate} onSignOut={()=>{if(confirmDraftLeave())void signOut()}} workingLocation={currentLocation?.name} workingLocationId={currentLocation?.id} workingLocationType={currentLocation?.type} workingLocationFixed={!!currentLocation&&workingLocation?.fixed===true} locationOverlay={locationDialog&&path!=='/working-location'&&me.deliveredActions.includes('locations.context')?<WorkingLocationDialog key={me.user.id+':'+me.policyVersion} onClose={closeLocationDialog}><WorkingLocation embedded me={me} selectedId={currentLocation?.id} scopeChanged={locationNeedsReview.current===me.user.id||!!workingLocation&&!currentLocation} onAccessChanged={invalidateLocation} onSelected={(option,policyVersion,fixed)=>locationDialogOpen.current&&selectLocation(option,policyVersion,fixed)} onNavigate={closeLocationDialog} onUnauthorized={unauthorized}/></WorkingLocationDialog>:null}><Fragment key={currentLocation?.id??'no-working-location'}>{contextPolicy&&!currentLocation&&checkedContext!==me.user.id+':'+contextPolicy&&path!=='/working-location'?<main className="workspace-content"><LoadingState message="Checking your working location…"/></main>:<>{path==='/administration/finance-providers'&&<FinanceProviders key={path} me={me} onBack={()=>navigate('/home')} onUnauthorized={unauthorized}/>}{path.startsWith('/administration/users')&&<UserManagement key={path} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>}{path.startsWith('/administration/roles')&&<RoleManagement key={path} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>}{path.startsWith('/administration/locations')&&<LocationManagement key={path} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/employees'||path.startsWith('/employees/'))&&<EmployeeManagement key={path} workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized} renderRelated={(tab,row)=>tab==='attendance'?<AttendanceHistory key={'employee-attendance|'+row.id} employeeId={row.id} employeeName={row.name} own={false} me={me} onNavigate={navigate} onUnauthorized={unauthorized}/>:<PayrollManagement key={'employee-payslips|'+row.id} employeeId={row.id} employeeName={row.name} path="/attendance/payroll/payslips" workingLocation={currentLocation} me={me} onNavigate={navigate} onUnauthorized={unauthorized}/>}/>}{(path==='/customers'||path.startsWith('/customers/'))&&<CustomerManagement key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized} onInvoiceHistory={me.deliveredActions.includes('sales.history.view')?customerId=>navigate('/sales/customer/'+customerId):undefined}/>}{(path==='/purchases'||path.startsWith('/purchases/'))&&<PurchaseManagement key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{path==='/billing/series'&&<BillingManagement key={path} me={me} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/sales-returns/history'||path.startsWith('/sales-returns/history/'))&&<SalesReturnHistory key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/leads'||path.startsWith('/leads/'))&&<LeadManagement key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/complaints'||path.startsWith('/complaints/'))&&<ComplaintManagement key={path} workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized} onAccessChanged={()=>void refresh(false,true)}/>}{(path==='/reports'||path.startsWith('/reports/'))&&<ReportManagement workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized} onAccessChanged={()=>void refresh(false,true)}/>}{(path==='/journals'||path.startsWith('/journals/'))&&<JournalManagement key={path} workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized} onAccessChanged={()=>void refresh(false,true)}/>}{(path==='/purchase-returns/history'||path.startsWith('/purchase-returns/history/'))&&<PurchaseReturnHistory key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{path==='/purchase-returns'&&<PurchaseReturnManagement me={me} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{path==='/sales-returns'&&<SalesReturnManagement me={me} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/estimates'||path.startsWith('/estimates/'))&&<EstimateManagement key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/sales'||path.startsWith('/sales/'))&&<SalesRegister key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{path==='/pos'&&<PosManagement key={path} me={me} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized} financeComplete={financeCashierApi.complete} confirmedFinanceAction={result=><FinanceCompletionStatus csrf={me.csrfToken} key={result.saleRef} saleId={result.saleRef} onUnauthorized={unauthorized}/>} reviewAction={(quoteInput,review,complete)=><FinanceCashierLauncher onComplete={complete} key={review.fingerprint} actorContext={me.user.id+':'+me.policyVersion} deliveredActions={me.deliveredActions} csrf={me.csrfToken} quoteInput={quoteInput} reviewedFingerprint={review.fingerprint} quoteExpiresAt={review.expiresAt} payableMinor={review.payableMinor} onUnauthorized={unauthorized}/>}/>}{(path==='/delivery'||path.startsWith('/delivery/'))&&<DeliveryManagement key={path} workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/wallet'||path.startsWith('/wallet/'))&&<WalletManagement key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/discounts'||path.startsWith('/discounts/')||path==='/coupons'||path.startsWith('/coupons/'))&&<DiscountManagement key={path} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/stock-transfers'||path.startsWith('/stock-transfers/'))&&<TransferManagement key={path} workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/inventory'||path.startsWith('/inventory/'))&&<InventoryManagement key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/catalog'||path.startsWith('/catalog/'))&&<ProductCatalog key={path} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/tax-policies'||path.startsWith('/tax-policies/'))&&<ProductTaxManagement key={path} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/products'||path.startsWith('/products/'))&&<ProductManagement key={path+'|'+(currentLocation?.id??'')} me={me} path={path} workingLocation={currentLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}{(path==='/attendance'||path.startsWith('/attendance/'))&&(path==='/attendance/me/payslips'?<OwnPayslips key={path} me={me} onNavigate={navigate} onUnauthorized={unauthorized}/>:path.startsWith('/attendance/payroll')?<PayrollManagement key={path} workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>:path==='/attendance/mark'||(path==='/attendance'&&me.deliveredActions.includes('attendance.own.mark'))?<AttendanceMark key={path} me={me} onNavigate={navigate} onUnauthorized={unauthorized}/>:path==='/attendance/records'||(path==='/attendance'&&me.deliveredActions.includes('attendance.records.view'))?<AttendanceHistory key={path} own={false} workingLocation={currentLocation} me={me} onNavigate={navigate} onUnauthorized={unauthorized}/>:path==='/attendance/history'||(path==='/attendance'&&me.deliveredActions.includes('attendance.own.history'))?<AttendanceHistory key={path} own={true} me={me} onNavigate={navigate} onUnauthorized={unauthorized}/>:<AttendanceSetup key={path} workingLocation={currentLocation} me={me} path={path} onNavigate={navigate} onUnauthorized={unauthorized}/>)}{path==='/employee-portal'&&<EmployeePortal key={me.policyVersion} me={me} onUnauthorized={unauthorized} onNavigate={navigate} attendanceSummary={<AttendancePortalSummary key={me.user.id+'|'+me.policyVersion} me={me} onUnauthorized={unauthorized}/>}/>} {path==='/working-location'&&<WorkingLocation key={me.user.id+':'+me.policyVersion} me={me} returnPath={returnPath} selectedId={currentLocation?.id} scopeChanged={locationNeedsReview.current===me.user.id||!!workingLocation&&!currentLocation} onAccessChanged={invalidateLocation} onSelected={selectLocation} onNavigate={navigate} onUnauthorized={unauthorized}/>}</>}</Fragment></Workspace></ViewPreferences><div className="private-loading"><LoadingState message="Checking access…"/></div></>;}
  if(screen==='login')return <AuthScreen onAuthenticated={authenticated}/>;
  if(screen==='checking')return <AuthLayout><h1>Checking sign-in</h1><LoadingState message="Please wait."/></AuthLayout>;
  const expired=screen==='expired',logout=screen==='logout';
  return <AuthLayout><h1>{expired?'Session expired':logout?'Sign-out status unknown':'Sign-in unavailable'}</h1><p className="auth-subtitle">{expired||logout?'Your private screen is cleared.':'Your sign-in could not be confirmed.'}</p><section className="auth-card status-card"><p role="status">{expired?'Sign in again to continue.':logout?(working?'Signing out. Please wait.':'We could not confirm server sign-out. Retry safely before continuing.'):'Check your connection and try again.'}</p></section><button className="primary-button" disabled={working} onClick={()=>expired?setScreen('login'):logout?void signOut():void refresh(false,true)}><LoadingLabel active={logout&&working}>{expired?'Sign in':logout?(working?'Signing out…':'Retry sign out'):'Try again'}</LoadingLabel></button></AuthLayout>;
}
