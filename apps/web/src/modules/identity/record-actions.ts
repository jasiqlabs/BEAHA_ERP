import type {AuthMe,UserSummary,RoleSummary,RoleDetail,ActionRegistry,LocationView,RegistrationView} from '@beaha/contracts';
import {permissions as P} from './admin-api.ts';
import {L,canManageAssociations} from '../locations/location-api.ts';

export type RecordAction={label:string;path:string;primary?:boolean;danger?:boolean};
const users='/administration/users',roles='/administration/roles',locations='/administration/locations',registrations=locations+'/registrations';
const may=(me:AuthMe,...actions:string[])=>actions.every(a=>me.deliveredActions.includes(a));
export const viewAction=(path:string):RecordAction=>({label:'View details',path});
const permitted=(me:AuthMe,keys:readonly string[]|undefined,action:string)=>!!keys?.includes(action)&&may(me,action);

export function userActions(me:AuthMe,u:UserSummary):RecordAction[]{
 if(!may(me,P.userView))return [];
 const path=users+'/'+u.id,actions:RecordAction[]=[],edit=permitted(me,u.allowedActions,P.userEdit);
 if(edit)actions.push({label:'Edit user',path:path+'/edit',primary:true});
 if(permitted(me,u.allowedActions,L.assign)&&me.user.id!==u.id)actions.push({label:'Manage location access',path:path+'/locations'});
 if(edit&&(me.user.id!==u.id||u.protected))actions.push({label:'Change mobile number',path:path+'/mobile'});
 if(!u.protected&&(u.active||u.roleActive)&&permitted(me,u.allowedActions,P.userStatus))actions.push({label:u.active?'Deactivate user':'Activate user',path:path+'/status',danger:u.active});
 return actions;
}
export function mayCopyRole(me:AuthMe,role:RoleSummary){return !role.protected&&role.active&&may(me,P.roleCreate,P.roleGrants);}
export function roleActions(me:AuthMe,role:RoleSummary & Partial<Pick<RoleDetail,'actionKeys'>>,registry?:ActionRegistry):RecordAction[]{
 if(!may(me,P.roleView))return [];
 const path=roles+'/'+role.id,actions:RecordAction[]=[];
 if(!role.protected&&permitted(me,role.allowedActions,P.roleEdit))actions.push({label:'Edit role',path:path+'/edit',primary:true});
 if(mayCopyRole(me,role)){const assignable=registry?new Set(registry.groups.flatMap(g=>g.features.flatMap(f=>f.actions)).filter(a=>a.assignable).map(a=>a.key)):undefined;if(assignable?role.actionKeys?.every(k=>assignable.has(k)):role.canCopy===true)actions.push({label:'Copy role',path:path+'/copy'});}
 if(permitted(me,role.allowedActions,P.roleUsers))actions.push({label:'View assigned users',path:path+'/users'});
 if(!role.protected&&may(me,P.roleGrants)&&permitted(me,role.allowedActions,P.roleStatus))actions.push({label:role.active?'Deactivate role':'Activate role',path:path+'/status',danger:role.active});
 return actions;
}
export function locationActions(me:AuthMe,row:LocationView):RecordAction[]{
 if(!may(me,L.view))return [];
 const path=locations+(row.type==='BRANCH'?'/branches/':'/warehouses/')+row.id,actions:RecordAction[]=[];
 if(permitted(me,row.allowedActions,L.edit))actions.push({label:'Edit details',path:path+'/edit',primary:true});
 if(canManageAssociations(row,me.deliveredActions))actions.push({label:'Manage associations',path:path+'/associations'});
 if(permitted(me,row.allowedActions,L.registrationManage))actions.push({label:'Manage registration link',path:path+'/registration'});
 if(row.registrationId&&(may(me,L.registrationView)||may(me,L.registrationManage)))actions.push({label:'View legal registration',path:registrations+'/'+row.registrationId});
 if(permitted(me,row.allowedActions,L.history))actions.push({label:'View history',path:path+'/history'});
 if(permitted(me,row.allowedActions,L.status))actions.push({label:row.active?'Deactivate location':'Activate location',path:path+'/status',danger:row.active});
 return actions;
}
export function registrationActions(me:AuthMe,row:RegistrationView):RecordAction[]{
 return permitted(me,row.allowedActions,L.registrationManage)?[{label:'Edit registration',path:registrations+'/'+row.id+'/edit',primary:true}]:[];
}
