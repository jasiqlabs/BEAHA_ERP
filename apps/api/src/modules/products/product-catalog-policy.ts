export const C={view:'products.catalog.view',lookup:'products.catalog.lookup'} as const;
export const SALE_VIEW='products.pricing.view';
export const MASTER_VIEW='products.master.view';
export type CatalogRow={sku_id:string;family_id:string;name:string;attributes:Record<string,string>;item_code:string;item_code_key:string;barcode:string|null;kind:'GOODS'|'SERVICE';unit_name:string;serialized:boolean;family_active:boolean;sku_active:boolean;brand_name:string|null;group_name:string|null;category_name:string|null;sale_minor:string|null};
export function catalogProjection(row:CatalogRow,actions:readonly string[],availableQty?:string){
 const variantLabel=Object.entries(row.attributes).map(([k,v])=>k+': '+v).join(' · ')||'Default item',active=row.family_active&&row.sku_active;
 const configured=row.sale_minor!==null&&BigInt(row.sale_minor)>0n;
 return {skuId:row.sku_id,familyId:row.family_id,name:row.name,variantLabel,itemCode:row.item_code,barcode:row.barcode,kind:row.kind,unitLabel:row.unit_name,serialized:row.serialized,brandName:row.brand_name,groupName:row.group_name,categoryName:row.category_name,active,priceConfigured:configured,...(actions.includes(SALE_VIEW)?{sellingPriceMinor:configured?String(row.sale_minor):null}:{}),...(availableQty!==undefined&&actions.includes('inventory.stock.view')&&active&&row.kind==='GOODS'?{availability:'CURRENT' as const,availableQty}:{availability:'UNAVAILABLE_UNTIL_OWNER' as const}),allowedActions:[C.view,C.lookup].filter(k=>actions.includes(k)&&(k!==C.lookup||active))};
}
export function catalogAction(actions:readonly string[],search:string,detail=false){
 if(actions.includes(C.view))return C.view;
 if(!detail&&search&&actions.includes(C.lookup))return C.lookup;
 return null;
}
export function canInspectInactive(actions:readonly string[]){return actions.includes(C.view)&&actions.includes(MASTER_VIEW);}
export function catalogActiveMode(actions:readonly string[],requested:boolean|undefined){
 if(requested===false&&!canInspectInactive(actions))return null;
 return requested??true;
}

/** Catalog can reference private SKU images only when the existing image-byte reader is authorized. */
export function catalogImageRefsAllowed(actions:readonly string[]){return [C.view,MASTER_VIEW,'products.image.view'].every(action=>actions.includes(action));}
