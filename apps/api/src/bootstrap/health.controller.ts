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
import { randomUUID } from 'node:crypto';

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
    try {
      if (await identityFoundationReady(this.db) && await locationReady(this.db) && await employeeReady(this.db) && await attendanceSetupReady(this.db) && await productMasterReady(this.db) && await productPricingReady(this.db) && await productCatalogReady(this.db) && await customerReady(this.db) && await inventoryReady(this.db) && await purchaseDraftReady(this.db) && await stockTransfersReady(this.db) && await discountsReady(this.db) && await walletReady(this.db) && await deliveryReady(this.db) && await salesPreviewReady(this.db) && await financeProviderReady(this.db) && await estimateReady(this.db) && await salesReturnReady(this.db) && await purchaseReturnReady(this.db) && await leadsReady(this.db) && await complaintsReady(this.db) && await journalsReady(this.db) && await reportingReady(this.db)) return { status: 'ready' };
    } catch {
      // Bound diagnostics for repeated readiness polls; never expose driver details.
      const now = Date.now();
      if (now - this.lastDiagnosticAt >= 60000) {
        this.lastDiagnosticAt = now;
        console.error(JSON.stringify({ severity: 'error', category: 'READINESS_CHECK_FAILED', correlation: randomUUID() }));
      }
    }
    throw new ServiceUnavailableException();
  }
}
