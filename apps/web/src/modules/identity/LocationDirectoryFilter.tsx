import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {roleApi,bad} from './admin-api.ts';
import {locationApi} from '../locations/location-api.ts';
import {notice} from './AdminShared.tsx';

type Option={id:string;name:string;active:boolean};
export function LocationDirectoryFilter({type,value,onChange,onUnauthorized,labelOverride}:{labelOverride?:string;type:'BRANCH'|'WAREHOUSE'|'ROLE';value:string;onChange:(v:string)=>void;onUnauthorized:()=>void}){
 const label=type==='BRANCH'?'Branch':type==='WAREHOUSE'?'Warehouse':'Role',plural=type==='BRANCH'?'branches':type==='WAREHOUSE'?'warehouses':'roles';
 return <SearchableSelect<Option> key={type} label={labelOverride??label} value={value} placeholder={'All '+plural} clearLabel={'All '+plural} searchPlaceholder={'Search '+plural+'…'} load={async(search,cursor)=>{const q={search,cursor,limit:25};const p=type==='ROLE'?await roleApi.roles(q):await locationApi.list({...q,type});if(type!=='ROLE'&&p.items.some(row=>!('type'in row)||row.type!==type))return bad();return {items:p.items.map(row=>({id:row.id,name:row.name,active:row.active})),nextCursor:p.nextCursor};}} onChange={onChange} optionLabel={row=>row.name+(row.active?'':' · Inactive')} errorMessage={e=>notice(e).message} onError={e=>{if(notice(e).status===401)onUnauthorized();}}/>;
}
