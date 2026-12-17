import {useState} from 'react';
import {InitialItemSetup} from './InitialItemSetup.tsx';
import type {InitialSetup} from './item-setup-plan.ts';
import {FamilyDirectory} from './ProductDirectory.tsx';
import {FamilyForm} from './ProductFamilyForm.tsx';
import {FamilyRoute} from './ProductDetail.tsx';
import {MasterChooser,MasterDirectory} from './ProductMasters.tsx';
import {P,masterKinds} from './product-api.ts';
import type {MasterKind} from './product-api.ts';
import {can,root,Unavailable} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
import './products.css';
function NewItemWorkspace(props:Props){
 const {me,onNavigate}=props,back=()=>onNavigate(root);
 const [saved,setSaved]=useState<{id:string;setup:InitialSetup}|null>(null);
 const open=(id:string)=>onNavigate(can(me,P.view)?root+'/'+id:root);
 return <><FamilyForm props={props} completing={!!saved} onDone={(id,setup)=>{setSaved({id,setup:setup??{actor:me.user.id,policyVersion:me.policyVersion,plans:[]}});}} onCancel={back} onRefresh={back}/>{saved&&<InitialItemSetup props={props} id={saved.id} setup={saved.setup} onFinish={()=>open(saved.id)}/>}</>;
}
export function ProductManagement(props:Props){
 const {me,path,onNavigate}=props,back=()=>onNavigate(root);
 if(!can(me,P.view)&&!can(me,P.create))return <Unavailable onBack={()=>onNavigate('/home')}/>;
 const parts=path.split('/').filter(Boolean);
 if(parts[0]!=='products')return <Unavailable onBack={back}/>;
 if(parts.length===1)return <FamilyDirectory {...props}/>;
 if(parts[1]==='new'&&parts.length===2)return <NewItemWorkspace {...props}/>;
 if(parts[1]==='masters'){
  if(parts.length===2)return <MasterChooser {...props}/>;
  if(parts.length===3&&masterKinds.includes(parts[2] as MasterKind))return <MasterDirectory {...props} kind={parts[2] as MasterKind}/>;
 }
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parts[1]??''))return <FamilyRoute props={props} id={parts[1]!} segments={parts.slice(2)}/>;
 return <Unavailable onBack={back}/>;
}
