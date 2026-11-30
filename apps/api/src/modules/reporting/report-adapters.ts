import {salesReport} from '../sales/public.ts';
import {purchaseReport} from '../purchases/public.ts';
import {deliveryReport} from '../delivery/public.ts';
import {leadReport} from '../leads/public.ts';
import {salesReturnReport} from '../sales-returns/public.ts';
import {purchaseReturnReport} from '../purchase-returns/public.ts';
import {estimateReport} from '../estimates/public.ts';
import {inventoryReport} from '../inventory/public.ts';
import {stockTransferReport} from '../stock-transfers/public.ts';
import {walletReport} from '../wallet/public.ts';
import {complaintReport} from '../complaints/public.ts';
import {workforceReport} from '../employees/public.ts';
import {attendanceCentralReport,issuedPayrollReport} from '../attendance/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {taxReport} from './tax-report.ts';
import {paymentReport} from './payment-report.ts';
import {denied} from '../identity/public.ts';
import type {ReportRead} from './scoped-report-reader.ts';
import type {ReportKey} from './report-policy.ts';
/** Private registered read contracts only; no route or permission activation. */
const dated=(input:Parameters<ReportRead>[3])=>{if(!input.from||!input.to)throw denied();return {from:input.from,to:input.to};};
const adapters:Partial<Record<ReportKey,ReportRead>>={
 SALES:(tx,a,refs,i,c)=>salesReport(tx,a,'SALES',refs,{...dated(i),customerId:i.dimensions.customerId,skuId:i.dimensions.skuId},i.limit,c),
 CUSTOMER_SALES:(tx,a,refs,i,c)=>salesReport(tx,a,'CUSTOMER_SALES',refs,{...dated(i),customerId:i.dimensions.customerId,skuId:i.dimensions.skuId},i.limit,c),
 PURCHASE:(tx,a,refs,i,c)=>purchaseReport(tx,a,'PURCHASE',refs,{...dated(i),supplierId:i.dimensions.supplierId,skuId:i.dimensions.skuId},i.limit,c),
 SUPPLIER_PURCHASE:(tx,a,refs,i,c)=>purchaseReport(tx,a,'SUPPLIER_PURCHASE',refs,{...dated(i),supplierId:i.dimensions.supplierId,skuId:i.dimensions.skuId},i.limit,c),
 DELIVERY:(tx,a,refs,i,c)=>deliveryReport(tx,a,refs,{...dated(i),customerId:i.dimensions.customerId,deliveryType:i.dimensions.deliveryType,status:i.dimensions.status},i.limit,c),
 LEADS:(tx,a,refs,i,c)=>leadReport(tx,a,refs,{...dated(i),employeeId:i.dimensions.employeeId,product:i.dimensions.product,status:i.dimensions.status},i.limit,c),
 SALES_RETURN:(tx,a,refs,i,c)=>salesReturnReport(tx,a,refs,{...dated(i),customerId:i.dimensions.customerId,skuId:i.dimensions.skuId},i.limit,c),
 PURCHASE_RETURN:(tx,a,refs,i,c)=>purchaseReturnReport(tx,a,refs,{...dated(i),supplierId:i.dimensions.supplierId,skuId:i.dimensions.skuId},i.limit,c),
 ESTIMATE:(tx,a,refs,i,c)=>estimateReport(tx,a,refs,{...dated(i),customerId:i.dimensions.customerId,skuId:i.dimensions.skuId,status:i.dimensions.status},i.limit,c),
 PRODUCT_INVENTORY:(tx,a,refs,i,c)=>inventoryReport(tx,a,'PRODUCT_INVENTORY',refs,{skuId:i.dimensions.skuId,product:i.dimensions.product},i.limit,c),
 BRANCH_STOCK:(tx,a,refs,i,c)=>inventoryReport(tx,a,'BRANCH_STOCK',refs,{skuId:i.dimensions.skuId,product:i.dimensions.product},i.limit,c),
 WAREHOUSE_STOCK:(tx,a,refs,i,c)=>inventoryReport(tx,a,'WAREHOUSE_STOCK',refs,{skuId:i.dimensions.skuId,product:i.dimensions.product},i.limit,c),
 STOCK_TRANSFER:(tx,a,refs,i,c)=>stockTransferReport(tx,a,refs,{...dated(i),skuId:i.dimensions.skuId,state:i.dimensions.state},i.limit,c),
 WALLET:(tx,a,refs,i,c)=>walletReport(tx,a,refs,{...dated(i),customerId:i.dimensions.customerId},i.limit,c),
 PAYMENT_MODE:paymentReport,
 GST:taxReport('GST'),
 NON_GST:taxReport('LAWFUL_NON_GST'),
 // Not an empty report: no verified BE14 finance receiving contract yet.
 FINANCE_DO:async()=>{throw new ApiFault(503,{code:'REPORT_UNAVAILABLE',message:'Finance DO reporting is unavailable until verified lender configuration and source integration are complete.'});},
 ATTENDANCE:(tx,a,refs,i,c)=>attendanceCentralReport(tx,a,refs,{...dated(i),employeeId:i.dimensions.employeeId,status:i.dimensions.status},i.limit,c),
 WORKFORCE:(tx,a,refs,i,c)=>workforceReport(tx,a,refs,i.limit,c),
 ISSUED_PAYROLL:(tx,a,refs,i,c)=>issuedPayrollReport(tx,a,refs,dated(i),i.limit,c),
 COMPLAINTS:(tx,a,refs,i,c)=>complaintReport(tx,a,refs,{...dated(i),status:i.dimensions.status,skuId:i.dimensions.skuId,product:i.dimensions.product,brand:i.dimensions.brand},i.limit,c)
};
export function availableReportAdapter(key:ReportKey):ReportRead|undefined{return Object.hasOwn(adapters,key)?adapters[key]:undefined;}
