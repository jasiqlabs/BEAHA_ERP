/** Exact identifier matches are explicit candidates, never an implicit cart addition. */
export type ScanCandidate={skuId:string;unitRef?:string};
export function distinctScanCandidates<T extends ScanCandidate>(matches:readonly T[]):T[]{
 const seen=new Set<string>();return matches.filter(m=>{const key=JSON.stringify([m.skuId,m.unitRef??null]);if(seen.has(key))return false;seen.add(key);return true;});
}
export function scanState(matches:readonly ScanCandidate[],truncated=false){
 if(truncated||matches.length>1)return 'CHOOSE' as const;
 return matches.length===1?'MATCH' as const:'NO_MATCH' as const;
}
