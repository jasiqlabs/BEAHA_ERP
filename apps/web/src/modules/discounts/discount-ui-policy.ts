/** Read-only display helpers. Never infer all-record totals from a paginated list. */
export function currentPageCounts(rows:readonly {active:boolean;application?:'ITEM'|'BILL'}[]|undefined){
 if(!rows)return undefined;
 let active=0,item=0,bill=0;
 for(const row of rows){if(row.active)active++;if(row.application==='ITEM')item++;if(row.application==='BILL')bill++;}
 return {total:rows.length,active,inactive:rows.length-active,item,bill};
}

/** Only callers with an authorized organization-wide summary may display this. */
export function couponUsageMetrics(limit:string|null,count:string|undefined,capped:boolean){
 const redeemed=count===undefined?undefined:count+(capped?'+':'');
 const usageLimit=limit??'Unlimited';
 if(limit===null)return {usageLimit,redeemed,remaining:'Unlimited',progress:undefined};
 if(count===undefined||capped||BigInt(count)>BigInt(limit))return {usageLimit,redeemed,remaining:undefined,progress:undefined};
 const cap=BigInt(limit),used=BigInt(count);
 return {usageLimit,redeemed,remaining:(cap-used).toString(),progress:Number(used*10000n/cap)};
}
