import sharp from 'sharp';
import {ApiFault} from './http-fault.ts';
/** Internal trusted A4 SVG pages only; never accept SVG from an HTTP request. */
export async function renderDocumentPdf(pages:readonly string[]):Promise<Buffer>{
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
