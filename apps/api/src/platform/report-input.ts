/** Bounded date validation shared by owner read projections. */
export function validReportDate(v:string){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;}
export function validReportRange(from:string,to:string){return validReportDate(from)&&validReportDate(to)&&from<=to&&(Date.parse(to)-Date.parse(from))/86400000<366;}
export function validReportPage(limit:number){return Number.isInteger(limit)&&limit>=1&&limit<=50;}
