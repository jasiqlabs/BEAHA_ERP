import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,chmod,rm,readdir,writeFile,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {InventoryPhotoService,inventoryPhotoStorage} from '../src/modules/inventory/inventory-photo-service.ts';
import {verifyInventoryStageBytes} from '../src/modules/inventory/inventory-photo-preflight.ts';
import {InventoryPhotoCleanup} from '../src/modules/inventory/inventory-photo-cleanup.ts';
import {ApiFault} from '../src/platform/http-fault.ts';

const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actorId=ref(1),location=ref(2),other=ref(3);
const now=new Date('2026-11-28T00:00:00Z');
const req={token:'synthetic',csrf:'synthetic'};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFElEQVR4nGPUSNnCAANMDEgANwcAPvgBSLCF5vwAAAAASUVORK5CYII=','base64');
const actions=['inventory.inward','inventory.serial.photo_upload'];
const actor={user:{id:actorId},role:{protected:true},actions,policyVersion:'1'};
const fail=(status,code)=>e=>e instanceof ApiFault&&e.status===status&&e.safe.code===code;
async function withDir(work){const dir=await realpath(await mkdtemp(join(tmpdir(),'beaha-inventory-photo-')));await chmod(dir,0o700);try{return await work(dir);}finally{await rm(dir,{recursive:true,force:true});}}
function fixture(dir,options={}){
 let reservation,audit,authCalls=0;const calls=[];
 function tx(table){
  const q={};let criteria={};
  for(const op of ['whereNull','orderBy','forShare','forUpdate','select','whereIn'])q[op]=(...args)=>{calls.push([table,op,...args]);return q;};
  q.where=(...args)=>{calls.push([table,'where',...args]);if(typeof args[0]==='object')criteria={...criteria,...args[0]};return q;};
  q.count=()=>q;
  q.first=async()=>{if(table==='locations_location as l')return options.wrongScope||criteria['l.id']!==location?undefined:{id:location,name:'Warehouse',type:'WAREHOUSE'};if(table==='inventory_photo'){if(criteria.id===undefined)return {n:options.count??0};return reservation?{...reservation}:undefined;}throw Error('unexpected first '+table);};
  q.insert=async value=>{if(table==='inventory_photo'){reservation={...value,unit_id:null,bound_at:null,stored_at:null,delete_claimed_at:null,deleted_at:null};return;}if(table==='inventory_audit'){audit=value;return;}throw Error('unexpected insert');};
  q.update=async patch=>{assert.equal(table,'inventory_photo');Object.assign(reservation,patch);return 1;};
  return q;
 }
 tx.raw=async sql=>sql.startsWith('SELECT pg_advisory')?{}:{rows:[{now}]};
 const auth={async authorize(token,opts,work){authCalls++;assert.equal(token,req.token);assert.equal(opts.csrf,req.csrf);assert.equal(opts.mutation,true);if(opts.actions.some(k=>!(options.actions??actions).includes(k))||authCalls===options.revokeAt)throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});return work(tx,{...actor,actions:options.actions??actions});}};
 const svc=new InventoryPhotoService(auth,{BEAHA_INVENTORY_PRIVATE_DIR:dir,BEAHA_INVENTORY_IMAGES_ENABLED:'true',BEAHA_INVENTORY_STORAGE_PROVIDER:'local'});
 return {svc,calls,record:()=>reservation,audit:()=>audit};
}
test('QA11 real private file staging: decoded bytes match persisted digest and are not a public URL',{skip:process.platform==='win32'&&'POSIX directory permissions require Linux/macOS'},async()=>withDir(async dir=>{
 const f=fixture(dir),result=await f.svc.stage(req,location,png,'image/png'),row=f.record();
 assert.equal(result.stageId,row.id);assert.equal(result.expiresAt,'2026-11-28T00:30:00.000Z');assert.deepEqual(Object.keys(result).sort(),['expiresAt','stageId']);
 assert.equal(row.location_id,location);assert.equal(row.actor_id,actorId);assert.equal(row.content_type,'image/jpeg');assert.equal(row.stored_at,now);
 const bytes=await f.svc.images.read(row.storage_ref,row.byte_size,row.sha256);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256.toString('hex'));
 assert.equal(await verifyInventoryStageBytes([row],f.svc.images),true);
 assert.equal(f.audit().source_ref,row.id);assert.equal(f.audit().action_key,'inventory.serial.photo_upload');
 await writeFile(join(dir,row.storage_ref),Buffer.alloc(row.byte_size));assert.equal(await verifyInventoryStageBytes([row],f.svc.images),false);
}));
test('QA02/03: wrong scope, missing action, invalid image and stage cap do not reserve a file',{skip:process.platform==='win32'&&'POSIX directory permissions require Linux/macOS'},async()=>withDir(async dir=>{
 for(const [options,where,bytes,type,status,code] of [[{},other,png,'image/png',403,'ACCESS_DENIED'],[{actions:['inventory.inward']},location,png,'image/png',403,'ACCESS_DENIED'],[{},location,Buffer.from('bad'),'image/png',422,'VALIDATION'],[{count:500},location,png,'image/png',429,'INVENTORY_PHOTO_STAGE_LIMIT']]){
  const f=fixture(dir,options);await assert.rejects(f.svc.stage(req,where,bytes,type),fail(status,code));assert.equal(f.record(),undefined);assert.equal(f.audit(),undefined);
 }
 assert.deepEqual(await readdir(dir),[]);
}));
test('QA11: revoke access after bytes are written; no successful stage confirmation or audit',{skip:process.platform==='win32'&&'POSIX directory permissions require Linux/macOS'},async()=>withDir(async dir=>{
 const f=fixture(dir,{revokeAt:3});await assert.rejects(f.svc.stage(req,location,png,'image/png'),fail(403,'ACCESS_DENIED'));
 assert.equal(f.record().stored_at,null);assert.equal(f.audit(),undefined);assert.deepEqual(await readdir(dir),[]);
}));
test('private storage disabled or shared/nested path is rejected',async()=>withDir(async dir=>{
 for(const env of [{BEAHA_INVENTORY_PRIVATE_DIR:dir},{BEAHA_INVENTORY_PRIVATE_DIR:dir,BEAHA_INVENTORY_IMAGES_ENABLED:'true',BEAHA_INVENTORY_STORAGE_PROVIDER:'local',BEAHA_PRODUCT_PRIVATE_DIR:dir},{BEAHA_INVENTORY_PRIVATE_DIR:dir,BEAHA_INVENTORY_IMAGES_ENABLED:'true',BEAHA_INVENTORY_STORAGE_PROVIDER:'local',BEAHA_ATTENDANCE_PRIVATE_DIR:join(dir,'attendance')}])await assert.rejects(inventoryPhotoStorage(env).ready(),e=>e.kind==='UNAVAILABLE');
}));
test('QA11: cleanup only claims expired unbound stages; deletes bytes outside transaction',{skip:process.platform==='win32'&&'POSIX directory permissions require Linux/macOS'},async()=>withDir(async dir=>{
 const images=inventoryPhotoStorage({BEAHA_INVENTORY_PRIVATE_DIR:dir,BEAHA_INVENTORY_IMAGES_ENABLED:'true',BEAHA_INVENTORY_STORAGE_PROVIDER:'local'}),storage=images.newRef();await images.write(storage,Buffer.from('test'));
 const calls=[];let inTx=false,claimed=false,marked=false;const row={id:ref(4),storage_ref:storage,delete_claimed_at:null};
 function q(table){assert.equal(table,'inventory_photo');const o={};for(const method of ['whereNull','whereNotNull','where','whereIn','orderBy','limit','forUpdate','skipLocked'])o[method]=(...args)=>{calls.push([method,...args]);return o;};o.select=async()=>{assert.equal(inTx,true);return [row];};o.update=async patch=>{if(patch.delete_claimed_at){assert.equal(inTx,true);claimed=true;}else{assert.equal(inTx,false);assert.equal(claimed,true);marked=true;}return 1;};return o;}
 const db=Object.assign(q,{raw:sql=>sql,async transaction(work){inTx=true;try{return await work(Object.assign(q,{raw:sql=>sql}));}finally{inTx=false;}}});
 await new InventoryPhotoCleanup(db,images).sweep();assert.equal(marked,true);assert.deepEqual(await readdir(dir),[]);assert.ok(calls.some(x=>x[0]==='whereNull'&&x[1]==='unit_id'));assert.ok(calls.some(x=>x[0]==='skipLocked'));assert.ok(calls.some(x=>x[0]==='limit'&&x[1]===100));
}));
