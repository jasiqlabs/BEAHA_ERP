/** Stage at most two images at once; retain confirmed slots and preserve selection order. */
export async function stageMissingImages<F,S>(files:readonly F[],slots:(S|undefined)[],stage:(file:F)=>Promise<S>,isCurrent:()=>boolean,onProgress:(count:number)=>void):Promise<(S|undefined)[]|null>{
 const missing=files.map((_,i)=>i).filter(i=>slots[i]===undefined);
 for(let offset=0;offset<missing.length;offset+=2){
  if(!isCurrent())return null;
  const batch=missing.slice(offset,offset+2);
  const results=await Promise.allSettled(batch.map(i=>stage(files[i]!)));
  if(!isCurrent())return null;
  results.forEach((r,j)=>{if(r.status==='fulfilled')slots[batch[j]!]=r.value;});
  onProgress(files.filter((_,i)=>slots[i]!==undefined).length);
  const failed=results.find(r=>r.status==='rejected');
  if(failed?.status==='rejected')throw failed.reason;
 }
 return isCurrent()?files.map((_,i)=>slots[i]):null;
}
