import sharp from 'sharp';
import {ApiFault} from '../../platform/http-fault.ts';
import {supportsInvoice,RECEIPT_TEMPLATE,printConfig} from './sales-print-template.ts';

type Row=Readonly<Record<string,unknown>>;
function obj(v:unknown):Row{if(!v||typeof v!=='object'||Array.isArray(v))return printConfig();return v as Row;}
function label(v:unknown,optional=false,max=1000):string{if(optional&&(v===null||v===undefined||v===''))return '';if(typeof v!=='string'||!v.trim()||[...v].length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v))return printConfig();return v.trim();}
function amount(v:unknown,signed=false):bigint{const s=String(v);if(!(signed?/^-?(0|[1-9][0-9]{0,18})$/:/^(0|[1-9][0-9]{0,18})$/).test(s))return printConfig();const n=BigInt(s);if(n>9223372036854775807n||n< -9223372036854775807n)return printConfig();return n;}
function rupees(n:bigint){const a=n<0n?-n:n;return (n<0n?'-':'')+(a/100n).toLocaleString('en-IN')+'.'+String(a%100n).padStart(2,'0');}
const small=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'],tens=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
function below1000(n:number):string{if(n<20)return small[n]!;if(n<100)return tens[Math.floor(n/10)]!+(n%10?' '+small[n%10]:'');return small[Math.floor(n/100)]+' Hundred'+(n%100?' '+below1000(n%100):'');}
export function amountWords(n:bigint):string{
 if(n<0n||n>9223372036854775807n)return printConfig();
 function integer(v:bigint):string{if(v<1000n)return below1000(Number(v));for(const [scale,name] of [[10000000n,'Crore'],[100000n,'Lakh'],[1000n,'Thousand']] as const){if(v>=scale)return integer(v/scale)+' '+name+(v%scale?' '+integer(v%scale):'');}return printConfig();}
 return integer(n/100n)+' Rupees'+(n%100n?' and '+integer(n%100n)+' Paise':'')+' Only';
}
function xml(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));}
function wrap(s:string,max=76){const out:string[]=[];for(const part of s.split(/\r?\n/)){let line='';for(const word of part.split(/\s+/u)){for(let i=0,chars=[...word];i<chars.length;i+=max){const chunk=chars.slice(i,i+max).join('');if(line&&[...line+' '+chunk].length>max){out.push(line);line='';}line+=(line?' ':'')+chunk;}}if(line)out.push(line);}return out.length?out:[''];}
type Entry={text:string;bold?:boolean;fill?:boolean};
export function saleDocumentPages(h:Row,lines:readonly Row[],allocations:readonly Row[],receiptId?:string):string[]{
 const financeReceipt=receiptId!==undefined&&h.finance_receipt_ref===receiptId;
 const receipt=receiptId===undefined?undefined:allocations.find(a=>a.id===receiptId);
 if(receiptId!==undefined&&!receipt&&!financeReceipt||financeReceipt&&receipt)return printConfig();
 const gst=h.classification==='GST';
 if(!supportsInvoice(h.classification,h.template_revision)||receipt&&receipt.receipt_template_revision!==RECEIPT_TEMPLATE)return printConfig();
 const reg=obj(h.registration_snapshot),customer=obj(h.customer_snapshot),policy=obj(h.policy_snapshot),payable=amount(h.payable_minor),paid=amount(h.paid_minor),expected=amount(h.expected_finance_minor??'0');
 if(!lines.length||lines.length>100||allocations.length+(expected>0n?1:0)>20||paid+expected>payable)return printConfig();
 if(expected>0n){if(!h.finance_receipt_ref||h.finance_receipt_template_revision!==RECEIPT_TEMPLATE||!h.finance_receipt_display||allocations.some(a=>a.id===h.finance_receipt_ref||a.receipt_display===h.finance_receipt_display))return printConfig();}else if(financeReceipt||h.finance_receipt_ref||h.finance_receipt_display||h.finance_receipt_template_revision)return printConfig();
 const mode=(v:unknown)=>{if(v==='CASH')return 'Cash';if(v==='CARD')return 'Card';if(v==='UPI')return 'UPI';if(v==='WALLET')return 'Customer wallet';return printConfig();};
 const paymentTotal=allocations.reduce((n,a)=>{mode(a.mode);const v=amount(a.amount_minor);if(v<=0n)return printConfig();return n+v;},0n);
 if(paymentTotal!==paid)return printConfig();
 let gross=0n,discount=0n,tax=0n,taxable=0n,net=0n,cgst=0n,sgst=0n,igst=0n,serialCount=0;
 const body:Entry[]=[];
 const add=(text:string,bold=false,fill=false)=>{for(const line of wrap(text,bold?53:53))body.push({text:line,bold,fill});};
 const invoice=label(h.invoice_display,false,160),date=label(h.business_date,false,10);
 add('Invoice no. '+invoice+'    |    Date '+date,true,true);
 add('Branch: '+label(reg.branchName,false,160));
 add('Place of supply: '+label(policy.placeOfSupplyLabel,false,120));
 add('Sales by: '+label(policy.operatorName,false,160));
 add('Bill to: '+label(customer.name,false,160),true);
 add('Mobile: '+label(customer.mobile,false,32));
 if(customer.address)add('Billing address: '+label(customer.address));
 if(policy.deliveryAddress)add('Ship to: '+label(policy.deliveryAddress));
 for(const [i,l] of lines.entries()){
  const p=obj(l.product_snapshot),t=obj(l.tax_snapshot),g=amount(l.pre_discount_minor),d=amount(l.item_discount_minor)+amount(l.bill_discount_minor),c=amount(l.cgst_minor),s=amount(l.sgst_minor),it=amount(l.igst_minor),base=amount(l.taxable_minor),total=amount(l.line_payable_minor),post=amount(l.post_tax_discount_minor);
  if(l.ordinal!==i+1||d>g||post>d||base+c+s+it-post!==total||!gst&&(c+s+it!==0n)||it>0n&&(c>0n||s>0n))return printConfig();
  gross+=g;discount+=d;tax+=c+s+it;taxable+=base;net+=total;cgst+=c;sgst+=s;igst+=it;
  if(receipt||financeReceipt)continue;
  add(String(i+1)+'. '+label(p.name,false,320),true,true);
  add('Item code: '+label(p.itemCode,false,80)+(gst?'   |   HSN/SAC: '+label(p.hsn,false,16):''));
  add('Qty: '+label(l.entered_qty,false,32)+' '+label(p.unitLabel,false,80)+'   |   Rate: INR '+rupees(amount(l.unit_price_minor))+' per base unit');
  add('Gross: '+rupees(g)+'   |   Discount: '+rupees(d)+'   |   Amount: '+rupees(total));
  if(gst){const applied=obj(t.applied),bps=applied.totalBps;if(typeof bps!=='number'||!Number.isInteger(bps)||bps<0||bps>10000)return printConfig();add('GST '+String(bps/100)+'%  |  Taxable '+rupees(base)+'  |  CGST '+rupees(c)+'  SGST '+rupees(s)+'  IGST '+rupees(it));}
  if(!Array.isArray(p.serials))return printConfig();serialCount+=p.serials.length;if(serialCount>500)return printConfig();
  for(const unit of p.serials){const u=obj(unit);add('Serial: '+label(u.serialDisplay,false,160));if(!Array.isArray(u.imeis)||u.imeis.length>2)return printConfig();for(const imei of u.imeis)add('IMEI: '+label(imei,false,32));}
 }
 const rounding=amount(h.rounding_adjustment_minor,true);
 if(rounding< -50n||rounding>50n||gross!==amount(h.gross_minor)||discount!==amount(h.discount_minor)||tax!==amount(h.tax_minor)||net+rounding!==payable)return printConfig();
 if(financeReceipt){add('Finance allocation receipt no. '+label(h.finance_receipt_display,false,160),true,true);add('Invoice total: INR '+rupees(payable));add('Expected lender allocation: INR '+rupees(expected),true,true);add(amountWords(expected),true);add('Customer down payment due: INR '+rupees(payable-expected));add('Recorded customer collection: INR '+rupees(paid));add('Remaining customer amount: INR '+rupees(payable-expected-paid));add('Expected finance allocation only. Lender disbursement is not confirmed.',true);}
 else if(receipt){const a=amount(receipt.amount_minor);add('Receipt no. '+label(receipt.receipt_display,false,160),true,true);const recorded=new Date(String(receipt.recorded_at));if(!Number.isFinite(+recorded))return printConfig();add('Receipt date: '+new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'2-digit',year:'numeric'}).format(recorded));add('Payment mode: '+mode(receipt.mode));if(receipt.reference_display)add('Reference: '+label(receipt.reference_display,false,160));add('Invoice total: INR '+rupees(payable));add('Amount received: INR '+rupees(a),true,true);add(amountWords(a),true);add('Total recorded against invoice: INR '+rupees(paid));add('Outstanding on recorded invoice: INR '+rupees(payable-paid));if(expected>0n){add('Expected lender allocation: INR '+rupees(expected));add('Remaining customer amount: INR '+rupees(payable-paid-expected));}}
 else {add('Invoice totals (INR)',true,true);add('Gross '+rupees(gross)+'   |   Discount '+rupees(discount));if(gst){add('Taxable '+rupees(taxable)+'   |   GST '+rupees(tax));add('CGST '+rupees(cgst)+'   |   SGST '+rupees(sgst)+'   |   IGST '+rupees(igst));}add('Round-off: '+rupees(rounding));add('Grand total: INR '+rupees(payable),true,true);add(amountWords(payable),true);for(const a of allocations)add(mode(a.mode)+': INR '+rupees(amount(a.amount_minor))+'   |   Receipt '+label(a.receipt_display,false,160));add('Paid: INR '+rupees(paid)+'   |   Outstanding: INR '+rupees(payable-paid),true);if(expected>0n){add('Expected finance allocation: INR '+rupees(expected)+'   |   Receipt '+label(h.finance_receipt_display,false,160));add('Remaining customer amount: INR '+rupees(payable-paid-expected));add('Expected finance is not confirmed lender disbursement.');}}
 const seller=label(reg.legalName,false,200),address=label(reg.registeredAddress,false,1000);
 const head=[...wrap(seller,40),...wrap(address,53),...(gst?['GSTIN: '+label(reg.gstin,false,16)]:[])];
 const title=financeReceipt?'FINANCE ALLOCATION RECEIPT':receipt?'PAYMENT RECEIPT':gst?'TAX INVOICE':'BILL OF SUPPLY',accent=receipt||financeReceipt?'#9a4c16':gst?'#194c88':'#a32424',pale=receipt||financeReceipt?'#fff0df':gst?'#e7effa':'#fbe9e9';
 const top=90+head.length*14,capacity=Math.floor((758-top)/14);
 if(capacity<20||body.length>capacity*80)return printConfig();
 const count=Math.max(1,Math.ceil(body.length/capacity)),pages:string[]=[];
 for(let i=0;i<count;i++){
  const text=(s:string,x:number,y:number,size:number,bold=false,color='#18212a',center=false)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+(bold?'700':'400')+'" fill="'+color+'" '+(center?'text-anchor="middle"':'')+'>'+xml(s)+'</text>';
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1190" height="1684" viewBox="0 0 595 842"><rect width="595" height="842" fill="#fff"/><rect x="20" y="20" width="555" height="802" fill="none" stroke="#b9b9b9"/><g font-family="DejaVu Sans, sans-serif">';
  svg+=text(title,297.5,43,15,true,accent,true);
  head.forEach((s,j)=>{svg+=text(s,297.5,62+j*14,j===0?12:9,j===0,'#18212a',true);});
  svg+='<path d="M32 '+(top-16)+'H563" stroke="'+accent+'"/>';
  body.slice(i*capacity,(i+1)*capacity).forEach((row,j)=>{const y=top+j*14;if(row.fill)svg+='<rect x="32" y="'+(y-11)+'" width="531" height="14" fill="'+pale+'"/>';svg+=text(row.text,38,y,9,row.bold);});
  if(i===count-1){svg+='<path d="M38 775H210 M385 775H555" stroke="#8b9299"/>';svg+=text(financeReceipt?'Reviewed by':"Receiver's signature",38,787,8,false)+text('Authorized signature',385,787,8,false);}
  svg+=text('Computer-generated document  |  Page '+(i+1)+' of '+count,297.5,808,8,false,'#58616c',true)+'</g></svg>';pages.push(svg);
 }
 return pages;
}
/** Bounded A4 raster PDF from controlled SVG only. No network, disk, or posting side effects. */
export async function renderSalePdf(h:Row,lines:readonly Row[],allocations:readonly Row[],receiptId?:string):Promise<Buffer>{
 const pages=saleDocumentPages(h,lines,allocations,receiptId);
 const objects:Buffer[]=[];const push=(s:string|Buffer)=>{objects.push(typeof s==='string'?Buffer.from(s):s);return objects.length;};
 push('<< /Type /Catalog /Pages 2 0 R >>');push('');
 const kids:number[]=[];
 try{for(const svg of pages){
  const jpeg=await sharp(Buffer.from(svg)).flatten({background:'#ffffff'}).jpeg({quality:90}).toBuffer();
  const image=push(Buffer.concat([Buffer.from('<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n'),jpeg,Buffer.from('\nendstream')]));
  const content='q 595 0 0 842 0 0 cm /Im0 Do Q\n',stream=push('<< /Length '+Buffer.byteLength(content)+' >>\nstream\n'+content+'endstream');
  kids.push(push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 '+image+' 0 R >> >> /Contents '+stream+' 0 R >>'));
 }}catch{throw new ApiFault(503,{code:'DOCUMENT_UNAVAILABLE',message:'Unable to render this document. Please try printing the recorded document again.'});}
 objects[1]=Buffer.from('<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.map(k=>k+' 0 R').join(' ')+'] >>');
 const chunks=[Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n','latin1')],offsets=[0];let size=chunks[0]!.length;
 objects.forEach((obj,i)=>{offsets.push(size);const chunk=Buffer.concat([Buffer.from((i+1)+' 0 obj\n'),obj,Buffer.from('\nendobj\n')]);chunks.push(chunk);size+=chunk.length;});
 chunks.push(Buffer.from('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+size+'\n%%EOF\n'));return Buffer.concat(chunks);
}
