import type {ReactNode} from 'react';
type IconName='brand'|'home'|'users'|'shield'|'building'|'employee'|'location'|'user'|'menu'|'close'|'arrow'|'chevron'|'grid';
const shapes:Record<IconName,ReactNode>={
 brand:<><rect x="3" y="3" width="7" height="7" rx="1.4" fill="currentColor" stroke="none"/><rect x="14" y="3" width="7" height="7" rx="1.4" fill="currentColor" stroke="none"/><rect x="3" y="14" width="7" height="7" rx="1.4" fill="currentColor" stroke="none"/><rect x="14" y="14" width="7" height="7" rx="1.4" fill="currentColor" stroke="none"/></>,
 home:<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z"/>,
 users:<><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v3"/></>,
 shield:<path d="m12 3 8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Zm-4 9 3 3 5-6"/>,
 building:<path d="M4 21V3h16v18M2 21h20M8 7h2m4 0h2M8 11h2m4 0h2M9 21v-6h6v6"/>,
 employee:<><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M5 16q4-6 8 0m2-7h3m-3 4h3"/></>,
 location:<><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
 user:<><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
 menu:<path d="M4 6h16M4 12h16M4 18h16"/>,close:<path d="m6 6 12 12M18 6 6 18"/>,arrow:<path d="M7 17 17 7M7 7h10v10"/>,chevron:<path d="m9 18 6-6-6-6"/>,grid:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>
};
export function WorkspaceIcon({name}:{name:IconName}){return <svg className="workspace-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;}
const metadata:Record<string,{icon:IconName;description:string}>={
 '/reports':{icon:'grid',description:'Review authorized dashboards and reports'},
 '/administration/users':{icon:'users',description:'Manage authorized accounts'},
 '/administration/roles':{icon:'shield',description:'Manage delivered permissions'},
 '/administration/finance-providers':{icon:'building',description:'Manage draft finance provider settings and document mappings'},
 '/administration/locations':{icon:'building',description:'Manage branches and warehouses'},
 '/employees':{icon:'employee',description:'Manage authorized employee profiles'},
 '/billing/series':{icon:'shield',description:'Review verified billing series and branch bindings'},
 '/complaints':{icon:'grid',description:'Register and review scoped service complaints'},
 '/leads':{icon:'grid',description:'Manage inquiries in assigned branches'},
 '/purchase-returns/history':{icon:'grid',description:'Review recorded purchase returns in assigned branches and warehouses'},
 '/purchase-returns':{icon:'grid',description:'Find eligible items from an original supplier purchase'},
 '/sales-returns':{icon:'grid',description:'Find eligible items from an original sale'},
 '/sales-returns/history':{icon:'grid',description:'Review recorded returns in your assigned branches'},
 '/pos':{icon:'grid',description:'Review a sales cart in your authorized retail branch'},
 '/delivery':{icon:'location',description:'Manage authorized delivery bookings'},
 '/wallet':{icon:'grid',description:'Find and manage authorized customer store credit'},
 '/discounts':{icon:'grid',description:'Configure authorized discount rules'},
 '/coupons':{icon:'grid',description:'Configure and review coupons'},
 '/stock-transfers':{icon:'grid',description:'Create and dispatch authorized stock transfers'},
 '/purchases':{icon:'grid',description:'Manage suppliers and purchase drafts'},
 '/products':{icon:'grid',description:'Manage products and sellable items'},
 '/customers':{icon:'users',description:'Find and manage authorized customer records'},
 '/catalog':{icon:'grid',description:'Search products in your working branch'},
 '/tax-policies':{icon:'shield',description:'Manage tax classification drafts'},
 '/working-location':{icon:'location',description:'Choose your working location'},
 '/employee-portal':{icon:'user',description:'View your employee profile'}
};
export const navIcon=(path:string)=>metadata[path]?.icon??'grid';
export const navDescription=(path:string)=>metadata[path]?.description??'Open authorized feature';
