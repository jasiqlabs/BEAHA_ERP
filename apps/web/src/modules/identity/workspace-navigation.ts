/** Presentation only: grouping never adds a route or permission. */
const sections=[
  [
    "Workspace",
    "/working-location"
  ],
  [
    "Sales & customers",
    "/pos",
    "/sales",
    "/estimates",
    "/customers",
    "/leads",
    "/sales-returns",
    "/sales-returns/history",
    "/discounts",
    "/coupons",
    "/wallet"
  ],
  [
    "Stock & purchasing",
    "/products",
    "/catalog",
    "/products/masters/brand",
    "/products/masters/category",
    "/products/masters/group",
    "/products/masters/unit",
    "/products/masters/tag",
    "/inventory",
    "/inventory/inward",
    "/inventory/outward",
    "/inventory/movements",
    "/inventory/serials",
    "/stock-transfers",
    "/purchases/suppliers",
    "/purchases/suppliers/new",
    "/purchases",
    "/purchase-returns",
    "/purchase-returns/history"
  ],
  [
    "Delivery & service",
    "/delivery",
    "/complaints"
  ],
  [
    "People & payroll",
    "/employees",
    "/attendance",
    "/attendance/records",
    "/attendance/roster",
    "/attendance/payroll",
    "/attendance/payroll/payslips",
    "/attendance/settings",
    "/attendance/payroll/policy",
    "/employee-portal",
    "/attendance/mark",
    "/attendance/history",
    "/attendance/me/payslips"
  ],
  [
    "Accounts & reports",
    "/reports",
    "/journals",
    "/journals/accounts"
  ],
  [
    "Administration",
    "/administration/users",
    "/administration/roles",
    "/administration/locations",
    "/administration/locations/branches",
    "/administration/locations/warehouses",
    "/administration/locations/registrations",
    "/billing/series",
    "/tax-policies",
    "/administration/finance-providers"
  ]
] as const;
export function groupWorkspaceNavigation<T extends {path:string;allowedActions:readonly string[]}>(navigation:readonly T[],actions:readonly string[]){
 const permitted=navigation.filter(n=>n.allowedActions.length>0&&n.allowedActions.every(a=>actions.includes(a)));
 const seen=new Set<string>();
 const result:{label:string;items:T[]}[]=[];
 for(const [label,...paths] of sections){const items=paths.flatMap(path=>{const item=permitted.find(n=>n.path===path&&!seen.has(n.path));if(!item)return [];seen.add(path);return [item];});if(items.length)result.push({label,items});}
 const rest=permitted.filter(n=>{if(seen.has(n.path))return false;seen.add(n.path);return true;});
 if(rest.length)result.push({label:'Other permitted features',items:rest});
 return result;
}


type NavigationRoot={path:string;allowedActions:readonly string[]};
type MenuEntry=NavigationRoot&{label:string};
/** Expand only existing delivered parents into existing action-gated screen routes.
 * This is presentation, never server authorization or an additional role grant. */
export function workspaceSubmenuEntries(navigation:readonly NavigationRoot[],actions:readonly string[]):MenuEntry[]{
 const has=(a:string)=>actions.includes(a);
 const parent=(path:string)=>navigation.some(n=>n.path===path&&n.allowedActions.length>0&&n.allowedActions.every(has));
 const entries:MenuEntry[]=[];
 const add=(path:string,label:string,...required:string[])=>{if(required.every(has))entries.push({path,label,allowedActions:required});};
 // Derive shortcuts only from delivered parents and the existing grants checked by the destination.
 if(parent('/products')){
  const masterAction=['products.master.view','products.master.create'].find(has);
  if(masterAction)for(const [kind,label] of [['brand','Brands'],['category','Categories'],['group','Groups'],['unit','Units'],['tag','Tags']] as const)add('/products/masters/'+kind,label,masterAction);
 }
 if(parent('/inventory')){
  add('/inventory/inward','Stock inward','locations.context','inventory.inward');
  add('/inventory/outward','Stock outward','locations.context','inventory.outward');
  add('/inventory/movements','Stock movements','locations.context','inventory.movement.view');
  add('/inventory/serials','Serial / IMEI','locations.context','inventory.serial.view');
 }
 if(parent('/purchases')){
  if(has('suppliers.view'))add('/purchases/suppliers','Suppliers','locations.context','suppliers.view');
  else if(has('suppliers.create'))add('/purchases/suppliers/new','Add supplier','locations.context','suppliers.create');
 }
 if(parent('/attendance')){
  add('/attendance/records','Attendance records','attendance.records.view');
  add('/attendance/roster','Roster & schedules','attendance.roster.view');
  add('/attendance/settings','Workplace settings','attendance.settings.view');
  add('/attendance/mark','Clock in / out','employees.portal.access','attendance.own.mark');
  add('/attendance/history','My attendance','employees.portal.access','attendance.own.history');
 }
 if(parent('/attendance/payroll'))add('/attendance/payroll/payslips','Issued payslips','attendance.payroll.view');
 if(parent('/administration/locations')){
  const locationAction=['locations.view','locations.create'].find(has);
  const registrationAction=['locations.registration.view','locations.registration.manage'].find(has);
  if(locationAction){
   add('/administration/locations/branches','Branches',locationAction);
   add('/administration/locations/warehouses','Warehouses',locationAction);
  }
  if(registrationAction)add('/administration/locations/registrations','Legal registrations',registrationAction);
 }
 return entries;
}
export function workspaceMenuNavigation(navigation:readonly MenuEntry[],actions:readonly string[]):MenuEntry[]{
 const sub=workspaceSubmenuEntries(navigation,actions);
 const permitted=navigation.filter(n=>n.allowedActions.length>0&&n.allowedActions.every(a=>actions.includes(a)));
 const has=(a:string)=>actions.includes(a);
 const rootPresent=(path:string)=>permitted.some(n=>n.path===path);
 const purchaseEntry=has('purchases.view')||['purchases.create','purchases.cost_enter','suppliers.lookup'].every(has);
 const roots=permitted.filter(n=>!(n.path==='/inventory'&&!has('inventory.stock.view')&&sub.some(s=>s.path.startsWith('/inventory/')))&&!(n.path==='/purchases'&&!purchaseEntry&&sub.some(s=>s.path.startsWith('/purchases/suppliers')))&&!(n.path==='/purchase-returns/history'&&rootPresent('/purchase-returns'))&&!(n.path==='/attendance'&&sub.some(s=>s.path.startsWith('/attendance/')&&!s.path.startsWith('/attendance/payroll')))&&!(n.path==='/administration/locations'&&sub.some(s=>s.path.startsWith(n.path+'/'))));
 return [...roots.map(n=>({...n,label:n.path==='/employees'?'Employee directory':n.path==='/products'?'Items':n.path==='/inventory'&&has('inventory.stock.view')?'Stock overview':n.label})),...sub.filter(n=>!roots.some(r=>r.path===n.path))];
}
export function workspaceMenuSubgroup(path:string):string{
 if(path==='/products'||path==='/catalog'||path.startsWith('/products/masters/'))return 'Product Management';
 if(path==='/inventory'||path.startsWith('/inventory/')||path==='/stock-transfers')return 'Inventory Management';
 if(path==='/purchases'||path.startsWith('/purchases/')||path==='/purchase-returns'||path.startsWith('/purchase-returns/'))return 'Purchase Management';
 if(path==='/employees')return 'Employees';
 if(['/attendance','/attendance/records','/attendance/roster'].includes(path))return 'Attendance';
 if(['/attendance/payroll','/attendance/payroll/payslips'].includes(path))return 'Payroll';
 if(['/attendance/settings','/attendance/payroll/policy'].includes(path))return 'HR settings';
 if(['/employee-portal','/attendance/mark','/attendance/history','/attendance/me/payslips'].includes(path))return 'My workspace';
 if(path.startsWith('/administration/locations/'))return 'Locations';
 return '';
}
/** Legacy root URLs keep the exact destination priority used by App. */
export function workspaceMenuActivePath(path:string,actions:readonly string[]){
 if(path==='/inventory'){
  if(actions.includes('inventory.stock.view'))return path;
  if(actions.includes('inventory.inward'))return path+'/inward';
  if(actions.includes('inventory.outward'))return path+'/outward';
  if(actions.includes('inventory.movement.view'))return path+'/movements';
  if(actions.includes('inventory.serial.view'))return path+'/serials';
 }
 if(path==='/purchases'&&!actions.includes('purchases.view')&&!['purchases.create','purchases.cost_enter','suppliers.lookup'].every(a=>actions.includes(a))){
  if(actions.includes('suppliers.create')&&!actions.includes('suppliers.view'))return path+'/suppliers/new';
  if(actions.includes('suppliers.view'))return path+'/suppliers';
 }
 if(path==='/attendance'){
  if(actions.includes('attendance.own.mark'))return '/attendance/mark';
  if(actions.includes('attendance.records.view'))return '/attendance/records';
  if(actions.includes('attendance.own.history'))return '/attendance/history';
  if(actions.includes('attendance.settings.view'))return '/attendance/settings';
  if(actions.includes('attendance.roster.view'))return '/attendance/roster';
 }
 if(path==='/administration/locations')return actions.includes('locations.view')||actions.includes('locations.create')?path+'/branches':path+'/registrations';
 return path;
}

/** Auth/me places the preferred operational feature first. Never launch an ungranted path. */
const launchable=new Set(['/reports','/pos','/inventory','/purchases','/catalog','/leads','/complaints','/delivery','/employees','/attendance','/journals','/journals/accounts','/sales','/estimates','/customers','/stock-transfers','/employee-portal','/attendance/me/payslips']);
export function workspaceLanding(navigation:readonly {path:string;allowedActions:readonly string[]}[],actions:readonly string[]){
 return navigation.find(n=>launchable.has(n.path)&&n.allowedActions.length>0&&n.allowedActions.every(k=>actions.includes(k)))?.path??'/home';
}
/** Only return to an authorized feature root after a scope change, never a stale record or draft. */
export function locationReturnPath(path:string,navigation:readonly {path:string;allowedActions:readonly string[]}[],actions:readonly string[]){
 if(path==='/home'||path==='/profile')return path;
 const root=[...navigation,...workspaceSubmenuEntries(navigation,actions)].filter(n=>n.path!=='/working-location'&&n.allowedActions.length>0&&n.allowedActions.every(k=>actions.includes(k))&&(path===n.path||path.startsWith(n.path+'/'))).sort((x,y)=>y.path.length-x.path.length)[0]?.path??'/home';
 // Only stateless creation or stock entry screens may be reopened; never replay a record or draft.
 const entries:Record<string,readonly string[]>={
 '/estimates/new':['estimates.view','locations.context','products.pricing.view','customers.lookup','estimates.create'],
 '/purchases/new':['locations.context','purchases.create','purchases.cost_enter','suppliers.lookup'],
 '/inventory/inward':['locations.context','inventory.inward'],
 '/inventory/outward':['locations.context','inventory.outward'],
 '/delivery/new':['delivery.bookings.create'],
 '/stock-transfers/new':['stock_transfers.create'],
 '/leads/new':['leads.view','locations.context','leads.create'],
 '/complaints/new':['complaints.view','complaints.create'],
 '/journals/new':['journals.view','journals.create','journals.accounts.lookup']
 };
 const required=entries[path];
 return root!=='/home'&&required?.every(a=>actions.includes(a))?path:root;
}

/** Show every authorized group by default; only an explicit collapse hides its items. */
export function workspaceMenuGroupExpanded(rail:boolean,query:string,override?:boolean){return rail||!!query||(override??true);}
