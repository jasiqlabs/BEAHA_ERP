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
