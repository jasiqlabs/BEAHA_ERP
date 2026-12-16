import type {ProductMasterPage,ProductMasterView} from '@beaha/contracts';
import type {MasterKind} from './product-api.ts';

type ReadMasters=(kind:MasterKind,query:{search:string;active:true;limit:number})=>Promise<ProductMasterPage>;

/** Discover a confirmed master by its authoritative receipt identity, not label alone. */
export async function confirmedMasterChoice(read:ReadMasters,kind:MasterKind,id:string,name:string):Promise<ProductMasterView|null>{
 const search=name.trim();
 if(!search||!id)return null;
 const page=await read(kind,{search,active:true,limit:25});
 return page.items.find(row=>row.id===id&&row.active)??null;
}
