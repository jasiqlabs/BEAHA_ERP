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
    "/catalog",
    "/products",
    "/inventory",
    "/purchases",
    "/purchase-returns",
    "/purchase-returns/history",
    "/stock-transfers"
  ],
  [
    "Delivery & service",
    "/delivery",
    "/complaints"
  ],
  [
    "People & payroll",
    "/employee-portal",
    "/attendance",
    "/attendance/me/payslips",
    "/employees",
    "/attendance/payroll",
    "/attendance/payroll/policy"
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

/** Auth/me places the preferred operational feature first. Never launch an ungranted path. */
const launchable=new Set(['/reports','/pos','/inventory','/purchases','/catalog','/leads','/complaints','/delivery','/employees','/attendance','/journals','/journals/accounts','/sales','/estimates','/customers','/stock-transfers','/employee-portal','/attendance/me/payslips']);
export function workspaceLanding(navigation:readonly {path:string;allowedActions:readonly string[]}[],actions:readonly string[]){
 return navigation.find(n=>launchable.has(n.path)&&n.allowedActions.length>0&&n.allowedActions.every(k=>actions.includes(k)))?.path??'/home';
}
/** Only return to an authorized feature root after a scope change, never a stale record or draft. */
export function locationReturnPath(path:string,navigation:readonly {path:string;allowedActions:readonly string[]}[],actions:readonly string[]){
 if(path==='/home'||path==='/profile')return path;
 const root=navigation.filter(n=>n.path!=='/working-location'&&n.allowedActions.length>0&&n.allowedActions.every(k=>actions.includes(k))&&(path===n.path||path.startsWith(n.path+'/'))).sort((x,y)=>y.path.length-x.path.length)[0]?.path??'/home';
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
