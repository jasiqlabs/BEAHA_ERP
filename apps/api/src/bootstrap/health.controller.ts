import { Controller, Get, Header, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { Knex } from 'knex';
import { DATABASE } from '../platform/database.ts';
import { identityFoundationReady } from '../modules/identity/foundation-readiness.ts';
import { locationReady } from '../modules/locations/location-readiness.ts';
import { employeeReady } from '../modules/employees/employee-readiness.ts';
import { attendanceSetupReady } from '../modules/attendance/attendance-setup-readiness.ts';
import {productCatalogReady} from '../modules/products/product-catalog-readiness.ts';
import {productPricingReady} from '../modules/products/product-pricing-readiness.ts';
import {productMasterReady} from '../modules/products/product-master-readiness.ts';
import {customerReady} from '../modules/customers/customer-readiness.ts';
import {purchaseDraftReady} from '../modules/purchases/purchase-readiness.ts';
import {deliveryReady} from '../modules/delivery/delivery-readiness.ts';
import {estimateReady} from '../modules/estimates/estimate-readiness.ts';
import {complaintsReady} from '../modules/complaints/complaint-readiness.ts';
import {reportingReady} from '../modules/reporting/report-readiness.ts';
import {journalsReady} from '../modules/journals/journal-readiness.ts';
import {leadsReady} from '../modules/leads/lead-readiness.ts';
import {purchaseReturnReady} from '../modules/purchase-returns/purchase-return-readiness.ts';
import {salesReturnReady} from '../modules/sales-returns/return-readiness.ts';
import {salesPreviewReady} from '../modules/sales/sales-preview-readiness.ts';
import {financeProviderReady} from '../modules/finance-do/finance-provider-readiness.ts';
import {walletReady} from '../modules/wallet/wallet-readiness.ts';
import {discountsReady} from '../modules/discounts/discount-readiness.ts';
import {stockTransfersReady} from '../modules/stock-transfers/transfer-readiness.ts';
import {inventoryReady} from '../modules/inventory/inventory-readiness.ts';
import {operationDiagnostic} from '../platform/request-observability.ts';

@Controller('health')
export class HealthController {
  private lastDiagnosticAt = 0;
  constructor(@Inject(DATABASE) private readonly db: Knex) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  live() { return { status: 'alive' }; }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready() {
    // Preserve existing check order and short-circuit semantics. The name is
    // an internal fixed label, never part of the public readiness response.
    const checks=[
      ['IDENTITY',identityFoundationReady],['LOCATIONS',locationReady],['EMPLOYEES',employeeReady],['ATTENDANCE',attendanceSetupReady],
      ['PRODUCT_MASTER',productMasterReady],['PRODUCT_PRICING',productPricingReady],['PRODUCT_CATALOG',productCatalogReady],
      ['CUSTOMERS',customerReady],['INVENTORY',inventoryReady],['PURCHASES',purchaseDraftReady],['STOCK_TRANSFERS',stockTransfersReady],
      ['DISCOUNTS',discountsReady],['WALLET',walletReady],['DELIVERY',deliveryReady],['SALES',salesPreviewReady],['FINANCE_DO',financeProviderReady],
      ['ESTIMATES',estimateReady],['SALES_RETURNS',salesReturnReady],['PURCHASE_RETURNS',purchaseReturnReady],['LEADS',leadsReady],
      ['COMPLAINTS',complaintsReady],['JOURNALS',journalsReady],['REPORTING',reportingReady]
    ] as const;
    let failed=false;
    for(const [name,check] of checks){
      let ready=false,cause:unknown;
      try{ready=await check(this.db);}catch(error){cause=error;}
      if(!ready){
        failed=true;
        const now=Date.now();
        if(now-this.lastDiagnosticAt>=60000){
          this.lastDiagnosticAt=now;
          operationDiagnostic('error','READINESS_'+name+'_UNAVAILABLE',cause);
        }
        break;
      }
    }
    if(!failed)return {status:'ready'};
    throw new ServiceUnavailableException();
  }
}
