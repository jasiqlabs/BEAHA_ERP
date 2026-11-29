import {ApiFault} from '../../platform/http-fault.ts';
export const RECEIPT_TEMPLATE='BE13_RECEIPT_A4_V1';
export function invoiceTemplate(classification:unknown){return classification==='GST'?'BE13_GST_A4_V1':classification==='LAWFUL_NON_GST'?'BE13_NON_GST_A4_V1':null;}
export function printConfig():never{throw new ApiFault(409,{code:'CONFIG_REQUIRED',message:'The recorded document does not have a supported verified print format. Contact your administrator.'});}
export function supportsInvoice(classification:unknown,revision:unknown){const expected=invoiceTemplate(classification);return expected!==null&&revision===expected;}
