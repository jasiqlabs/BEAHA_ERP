import {ApiFault} from '../../platform/http-fault.ts';
import {renderDocumentPdf} from '../../platform/document-pdf.ts';
export const ESTIMATE_TEMPLATE='estimate-v1';
type Row=Readonly<Record<string,unknown>>;
function unavailable():never{throw new ApiFault(409,{code:'CONFIG_REQUIRED',message:'The saved estimate does not have verified printable details. Contact your administrator.'});}
function object(v:unknown):Row{if(!v||typeof v!=='object'||Array.isArray(v))return unavailable();return v as Row;}
function label(v:unknown,max=1000):string{if(typeof v!=='string'||!v.trim()||[...v].length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v))return unavailable();return v.trim();}
function amount(v:unknown,signed=false){if(typeof v!=='string'||!(signed?/^-?(0|[1-9][0-9]{0,18})$/:/^(0|[1-9][0-9]{0,18})$/).test(v))return unavailable();const n=BigInt(v);if(n>9223372036854775807n||n< -9223372036854775807n)return unavailable();return n;}
function money(n:bigint){const a=n<0n?-n:n;return (n<0n?'-':'')+'INR '+(a/100n).toLocaleString('en-IN')+'.'+String(a%100n).padStart(2,'0');}
function xml(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));}
function wrap(s:string){const result:string[]=[];for(const p of s.split(/\r?\n/)){const chars=[...p];for(let i=0;i<chars.length;i+=46)result.push(chars.slice(i,i+46).join(''));}return result;}
type Entry={text:string;strong:boolean};
/** Render only the saved revision; no current tax, rates, stock or payment lookup. */
export function estimateDocumentPages(h:Row,lines:readonly Row[]):string[]{
 if(h.template_revision!==ESTIMATE_TEMPLATE||!['GST','LAWFUL_NON_GST'].includes(String(h.classification))||!lines.length||lines.length>100)return unavailable();
 const branch=object(h.branch_snapshot),customer=object(h.customer_snapshot),registration=object(branch.registration),policy=object(object(h.price_policy_snapshot).policy);
 const number=amount(String(h.number));if(number<1n)return unavailable();
 const date=label(h.estimate_date,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return unavailable();
 const entries:Entry[]=[];const add=(s:string,strong=false)=>{for(const text of wrap(s))entries.push({text,strong});};
 add('EST-'+number+' | '+date,true);add(label(registration.legalName,200),true);add(label(branch.name,160));add(label(registration.registeredAddress));add('Customer: '+label(customer.name,160),true);
 if(customer.mobile)add('Mobile: '+label(customer.mobile,32));if(customer.address)add('Address: '+label(customer.address));
 if(policy.placeOfSupplyLabel)add('Place of supply: '+label(policy.placeOfSupplyLabel,120));
 let gross=0n,discount=0n,tax=0n,net=0n;
 for(const [i,l] of lines.entries()){
  if(l.ordinal!==i+1||l.classification!==h.classification)return unavailable();
  const p=object(l.product_snapshot),g=amount(l.gross_minor),d=amount(l.item_discount_minor)+amount(l.bill_discount_minor),c=amount(l.cgst_minor),s=amount(l.sgst_minor),it=amount(l.igst_minor),t=amount(l.tax_minor),base=amount(l.taxable_minor),post=amount(l.post_tax_discount_minor),total=amount(l.line_total_minor);
  if(d>g||post>d||c+s+it!==t||base+t-post!==total||it>0n&&(c>0n||s>0n)||h.classification==='LAWFUL_NON_GST'&&t!==0n||!['INCLUSIVE','EXCLUSIVE'].includes(String(l.price_basis))||(l.price_basis==='INCLUSIVE'?g-d!==total:g-d+post!==base))return unavailable();
  gross+=g;discount+=d;tax+=t;net+=total;
  add(String(i+1)+'. '+label(p.label,320),true);add('Qty: '+label(String(l.qty),32)+' '+label(p.unitLabel,80));add('Rate per base unit: '+money(amount(l.unit_price_minor)));add('Gross: '+money(g)+' | Discount: '+money(d));add('Tax: '+money(t)+' | Amount: '+money(total));
  if(h.classification==='GST'){add('Taxable: '+money(base));add('CGST '+money(c)+' | SGST '+money(s));add('IGST '+money(it));}
 }
 const rounding=amount(h.rounding_minor,true),total=amount(h.total_minor);
 if(rounding< -50n||rounding>50n||total%100n!==0n||gross!==amount(h.gross_minor)||discount!==amount(h.discount_minor)||tax!==amount(h.tax_minor)||net+rounding!==total)return unavailable();
 add('Gross: '+money(gross));add('Discount: '+money(discount));add('Tax: '+money(tax));add('Round-off: '+money(rounding));add('Estimate total: '+money(total),true);if(h.notes)add('Notes: '+label(h.notes));add('No stock or payment reservation.',true);
 const capacity=42,count=Math.ceil(entries.length/capacity);if(count<1||count>80)return unavailable();
 return Array.from({length:count},(_,i)=>{
  const text=(s:string,x:number,y:number,size:number,strong=false,color='#182435')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+(strong?'700':'400')+'" fill="'+color+'">'+xml(s)+'</text>';
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1190" height="1684" viewBox="0 0 595 842"><rect width="595" height="842" fill="#fff"/><rect x="24" y="24" width="547" height="794" fill="none" stroke="#CBD5E1"/><g font-family="DejaVu Sans, sans-serif">';
  svg+=text('BEAHA ERP · ESTIMATE',42,54,17,true)+text('NOT A TAX INVOICE',42,77,11,true,'#8A3A12')+'<path d="M42 89H553" stroke="#CBD5E1"/>';
  entries.slice(i*capacity,(i+1)*capacity).forEach((r,j)=>{const y=111+j*16;if(r.strong)svg+='<rect x="38" y="'+(y-12)+'" width="519" height="16" fill="#F1F5F9"/>';svg+=text(r.text,42,y,11,r.strong);});
  svg+=text('Estimate only · Page '+(i+1)+' of '+count,42,802,9,false,'#52647B')+'</g></svg>';return svg;
 });
}
export function renderEstimatePdf(h:Row,lines:readonly Row[]){return renderDocumentPdf(estimateDocumentPages(h,lines));}
