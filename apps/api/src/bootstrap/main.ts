import 'reflect-metadata';
import { isIP } from 'node:net';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Inject, Injectable, Module } from '@nestjs/common';
import type { OnApplicationShutdown } from '@nestjs/common';
import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import type { Knex } from 'knex';
import { loadApiConfig, requireNode24, ConfigError } from '../platform/config.ts';
import { createDatabase, DATABASE } from '../platform/database.ts';
import {ReportsController} from '../modules/reporting/reports.controller.ts';
import {ReportService} from '../modules/reporting/report-service.ts';
const REPORT_DATABASE=Symbol('BEAHA_REPORT_DATABASE');
import { SafeHttpErrorFilter } from '../platform/errors.ts';
import { observeHttp,operationDiagnostic } from '../platform/request-observability.ts';
import { HealthController } from './health.controller.ts';
import { AuthController } from '../modules/identity/auth.controller.ts';
import { IdentityAuthService } from '../modules/identity/auth-service.ts';
import { IdentityAdminService } from '../modules/identity/identity-admin-service.ts';
import { IdentityAdminController } from '../modules/identity/identity-admin.controller.ts';
import { LocationController, LocationScopeController } from '../modules/locations/location.controller.ts';
import { LocationService } from '../modules/locations/location-service.ts';
import {workspaceStreamScope,adminLocationUsers,adminUserLocationSummary} from '../modules/locations/public.ts';
import { EmployeeController } from '../modules/employees/employee.controller.ts';
import { EmployeeService } from '../modules/employees/employee-service.ts';
import { EmployeePortalHook,employeePortalSelf } from '../modules/employees/employee-portal.ts';
import { AttendanceSetupService } from '../modules/attendance/attendance-setup-service.ts';
import { AttendanceSetupController } from '../modules/attendance/attendance-setup.controller.ts';
import { AttendanceMarkService } from '../modules/attendance/attendance-mark-service.ts';
import { AttendanceMarkController } from '../modules/attendance/attendance-mark.controller.ts';
import { AttendanceStageCleanup } from '../modules/attendance/attendance-stage-cleanup.ts';
import { AttendanceHistoryService } from '../modules/attendance/attendance-history-service.ts';
import { AttendanceHistoryController } from '../modules/attendance/attendance-history.controller.ts';
import { PayrollPolicyService } from '../modules/attendance/payroll-policy-service.ts';
import { PayrollPolicyController } from '../modules/attendance/payroll-policy.controller.ts';
import { PayrollReviewService } from '../modules/attendance/payroll-review-service.ts';
import { PayslipService } from '../modules/attendance/payslip-service.ts';
import { PayslipController } from '../modules/attendance/payslip.controller.ts';
import { PayrollReviewController } from '../modules/attendance/payroll-review.controller.ts';

import {TransferService,transferLocationObligation} from '../modules/stock-transfers/transfer-service.ts';
import {TransferRead} from '../modules/stock-transfers/transfer-read.ts';
import {DiscountController,CouponController} from '../modules/discounts/discount.controller.ts';
import {DiscountUsageRead} from '../modules/discounts/discount-usage-read.ts';
import {WalletHistory} from '../modules/wallet/wallet-history.ts';
import {WalletService} from '../modules/wallet/wallet-service.ts';
import {DeliveryService,deliveryLocationObligation} from '../modules/delivery/delivery-service.ts';
import {DeliveryRead} from '../modules/delivery/delivery-read.ts';
import {DeliveryPhotoService} from '../modules/delivery/delivery-photo.ts';
import {DeliveryPhotoCleanup} from '../modules/delivery/delivery-photo-cleanup.ts';
import {DeliveryController} from '../modules/delivery/delivery.controller.ts';
import {PosController,POS_CUSTOMER_LOOKUP} from '../modules/sales/pos.controller.ts';
import {EstimatesController,ESTIMATE_CUSTOMER_LOOKUP} from '../modules/estimates/estimates.controller.ts';
import {EstimateSaveService} from '../modules/estimates/estimate-save-service.ts';
import {EstimateConversionService} from '../modules/estimates/estimate-conversion-service.ts';
import {EstimateReadStore} from '../modules/estimates/estimate-read-store.ts';
import {EstimateLookup} from '../modules/estimates/estimate-lookup.ts';
import {ComplaintsController} from '../modules/complaints/complaints.controller.ts';
import {JournalsController} from '../modules/journals/journals.controller.ts';
import {LeadsController} from '../modules/leads/leads.controller.ts';
import {purchaseReturnRefsAt} from '../modules/purchase-returns/public.ts';
import {saleReturnRefsAt} from '../modules/sales-returns/public.ts';
import {PurchaseReturnsController} from '../modules/purchase-returns/purchase-returns.controller.ts';
import {SalesReturnsController} from '../modules/sales-returns/sales-returns.controller.ts';
import {SalesLookup} from '../modules/sales/sales-lookup.ts';
import {SalesQuoteService} from '../modules/sales/sales-quote-service.ts';
import {SalesController} from '../modules/sales/sales.controller.ts';
import {SalesCompletionService} from '../modules/sales/sales-completion-service.ts';
import {SalesHistoryStore} from '../modules/sales/sales-history-store.ts';
import {SalesBillingController} from '../modules/sales/sales-billing.controller.ts';
import {SalesBillingService} from '../modules/sales/sales-billing-service.ts';
import {FinanceProviderController} from '../modules/finance-do/finance-provider.controller.ts';
import {FinanceProviderService} from '../modules/finance-do/finance-provider-service.ts';
import {FinanceProviderVerificationService} from '../modules/finance-do/finance-provider-verification-service.ts';
import {FinanceCashierController} from '../modules/finance-do/finance-cashier.controller.ts';
import {FinanceCashierService} from '../modules/finance-do/finance-cashier-service.ts';
import {WalletController} from '../modules/wallet/wallet.controller.ts';
import {DiscountService} from '../modules/discounts/discount-service.ts';
import {StockTransfersController} from '../modules/stock-transfers/stock-transfers.controller.ts';
import {PurchaseCompletionService} from '../modules/purchases/purchase-completion-service.ts';
import {PurchaseDraftService} from '../modules/purchases/purchase-draft-service.ts';
import {PurchaseDraftRead} from '../modules/purchases/purchase-draft-read.ts';
import {PurchaseController,SupplierController} from '../modules/purchases/purchases.controller.ts';
import {CustomerService} from '../modules/customers/customer-service.ts';
import {purchasingCustomerIds} from '../modules/sales/public.ts';
import {creditCustomerIds} from '../modules/wallet/public.ts';
import {CustomerController} from '../modules/customers/customer.controller.ts';
import {InventoryController} from '../modules/inventory/inventory.controller.ts';
import {InventoryInwardService,inventoryIdentityChangeChecker} from '../modules/inventory/inventory-inward-service.ts';
import {InventoryOutwardService} from '../modules/inventory/inventory-outward-service.ts';
import {InventoryReadService} from '../modules/inventory/inventory-read-service.ts';
import {inventoryCatalogAvailability} from '../modules/inventory/inventory-catalog-availability.ts';
import {InventorySerialService} from '../modules/inventory/inventory-serial-service.ts';
import {InventoryPhotoService} from '../modules/inventory/inventory-photo-service.ts';
import {InventoryPhotoCleanup} from '../modules/inventory/inventory-photo-cleanup.ts';
import {ProductCatalogService} from '../modules/products/product-catalog-service.ts';
import {ProductPricingService} from '../modules/products/product-pricing-service.ts';
import {ProductMasterService} from '../modules/products/product-master-service.ts';
import {ProductImageService} from '../modules/products/product-image-service.ts';
import {ProductImageCleanup} from '../modules/products/product-image-cleanup.ts';
import {ProductsController,ProductMastersController,ProductTaxController,ProductCatalogController} from '../modules/products/products.controller.ts';

@Injectable()
class DatabaseShutdown implements OnApplicationShutdown {
  constructor(@Inject(DATABASE) private readonly db: Knex,@Inject(REPORT_DATABASE) private readonly reports:Knex) {}
  async onApplicationShutdown() { await Promise.all([this.db.destroy(),this.reports.destroy()]); }
}

async function main() {
  requireNode24(process.versions.node);
  const config = loadApiConfig(process.env);
  const db = createDatabase(config.databaseUrl);
  const reportDb=createDatabase(config.databaseUrl,4);
  @Module({
    controllers: [HealthController, AuthController, IdentityAdminController, LocationController, LocationScopeController, EmployeeController, AttendanceSetupController, AttendanceMarkController, AttendanceHistoryController, PayrollPolicyController, PayrollReviewController, PayslipController, ProductsController, ProductMastersController, ProductTaxController, ProductCatalogController, CustomerController, InventoryController, PurchaseController, SupplierController, StockTransfersController, DiscountController, CouponController, WalletController, DeliveryController, PosController, SalesBillingController, SalesController, EstimatesController, SalesReturnsController, PurchaseReturnsController, LeadsController, ComplaintsController, JournalsController, ReportsController, FinanceProviderController, FinanceCashierController],
    providers: [{ provide: DATABASE, useValue: db },{provide:REPORT_DATABASE,useValue:reportDb},{provide:ReportService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new ReportService(auth,reportDb,process.env)}, { provide: IdentityAuthService, useValue: new IdentityAuthService(db,process.env,async(tx,userId)=>!!await employeePortalSelf(tx,userId),async(tx,a)=>{const scope=await workspaceStreamScope(tx,a);const profile=!a.role.protected&&a.actions.includes('employees.portal.access')?await employeePortalSelf(tx,a.user.id):null;return {...scope,...(profile?{employeeId:profile.profileId}:{})};}) }, { provide: IdentityAdminService, inject:[IdentityAuthService], useFactory:(auth:IdentityAuthService)=>new IdentityAdminService(auth,process.env,new EmployeePortalHook(process.env),adminLocationUsers,adminUserLocationSummary) }, { provide: LocationService, inject:[IdentityAuthService], useFactory:(auth:IdentityAuthService)=>new LocationService(auth,process.env,[transferLocationObligation,deliveryLocationObligation]) }, {provide:EmployeeService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new EmployeeService(auth,process.env)}, {provide:AttendanceSetupService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new AttendanceSetupService(auth,process.env)}, {provide:AttendanceMarkService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new AttendanceMarkService(auth,process.env)}, {provide:AttendanceStageCleanup,inject:[AttendanceMarkService],useFactory:(mark:AttendanceMarkService)=>new AttendanceStageCleanup(db,mark.images)}, {provide:AttendanceHistoryService,inject:[IdentityAuthService,AttendanceMarkService],useFactory:(auth:IdentityAuthService,mark:AttendanceMarkService)=>new AttendanceHistoryService(auth,process.env,mark.images)}, {provide:PayrollPolicyService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new PayrollPolicyService(auth,process.env)}, {provide:PayrollReviewService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new PayrollReviewService(auth,process.env)}, {provide:PayslipService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new PayslipService(auth,process.env)}, {provide:ProductCatalogService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new ProductCatalogService(auth,process.env,inventoryCatalogAvailability)}, {provide:ProductPricingService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new ProductPricingService(auth,process.env)}, {provide:ProductMasterService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new ProductMasterService(auth,process.env,inventoryIdentityChangeChecker)}, {provide:ProductImageService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new ProductImageService(auth,process.env)}, {provide:ProductImageCleanup,inject:[ProductImageService],useFactory:(images:ProductImageService)=>new ProductImageCleanup(db,images.images)}, {provide:DiscountUsageRead,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new DiscountUsageRead(auth,process.env)}, {provide:WalletHistory,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new WalletHistory(auth,process.env)}, {provide:WalletService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new WalletService(auth,process.env)}, {provide:DiscountService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new DiscountService(auth,process.env)}, {provide:TransferService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new TransferService(auth,process.env)}, {provide:TransferRead,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new TransferRead(auth,process.env)}, {provide:PurchaseCompletionService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new PurchaseCompletionService(auth,process.env)}, {provide:PurchaseDraftService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new PurchaseDraftService(auth,process.env)}, {provide:PurchaseDraftRead,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new PurchaseDraftRead(auth,process.env,purchaseReturnRefsAt)}, {provide:CustomerService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new CustomerService(auth,process.env,{purchasing:purchasingCustomerIds,credit:creditCustomerIds})}, {provide:InventoryPhotoService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new InventoryPhotoService(auth,process.env)}, {provide:InventoryInwardService,inject:[IdentityAuthService,InventoryPhotoService],useFactory:(auth:IdentityAuthService,photos:InventoryPhotoService)=>new InventoryInwardService(auth,process.env,photos.images)}, {provide:InventoryOutwardService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new InventoryOutwardService(auth,process.env)}, {provide:InventoryReadService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new InventoryReadService(auth,process.env)}, {provide:InventorySerialService,inject:[IdentityAuthService,InventoryPhotoService],useFactory:(auth:IdentityAuthService,photos:InventoryPhotoService)=>new InventorySerialService(auth,process.env,photos.images)}, {provide:InventoryPhotoCleanup,inject:[InventoryPhotoService],useFactory:(photos:InventoryPhotoService)=>new InventoryPhotoCleanup(db,photos.images)}, {provide:DeliveryService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new DeliveryService(auth,process.env)}, {provide:DeliveryRead,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new DeliveryRead(auth,process.env)}, {provide:DeliveryPhotoService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new DeliveryPhotoService(auth,process.env)}, {provide:DeliveryPhotoCleanup,inject:[DeliveryPhotoService],useFactory:(photos:DeliveryPhotoService)=>new DeliveryPhotoCleanup(db,photos.images)}, {provide:SalesLookup,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new SalesLookup(auth,process.env)}, {provide:SalesQuoteService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new SalesQuoteService(auth)}, {provide:SalesCompletionService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new SalesCompletionService(auth,process.env)}, {provide:SalesHistoryStore,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new SalesHistoryStore(auth,process.env,saleReturnRefsAt)}, {provide:SalesBillingService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new SalesBillingService(auth,process.env)}, {provide:FinanceProviderService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new FinanceProviderService(auth,process.env)}, {provide:FinanceProviderVerificationService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new FinanceProviderVerificationService(auth,process.env)}, {provide:FinanceCashierService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new FinanceCashierService(auth,process.env)}, {provide:POS_CUSTOMER_LOOKUP,useExisting:CustomerService}, {provide:ESTIMATE_CUSTOMER_LOOKUP,useExisting:CustomerService}, {provide:EstimateSaveService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new EstimateSaveService(auth,process.env)}, {provide:EstimateConversionService,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new EstimateConversionService(auth,process.env)}, {provide:EstimateReadStore,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new EstimateReadStore(auth,process.env)}, {provide:EstimateLookup,inject:[IdentityAuthService],useFactory:(auth:IdentityAuthService)=>new EstimateLookup(auth,process.env)}, DatabaseShutdown],
  })
  class ApplicationModule {}
  let app: NestExpressApplication | undefined;
  try {
    app = await NestFactory.create<NestExpressApplication>(ApplicationModule, { logger: false, abortOnError: false });
    app.use(observeHttp);
    const server = app.getHttpAdapter().getInstance();
    server.disable('x-powered-by');
    app.use((_request:unknown,response:{setHeader(name:string,value:string):void},next:()=>void)=>{
      response.setHeader('X-Content-Type-Options','nosniff');
      response.setHeader('X-Frame-Options','DENY');
      response.setHeader('Referrer-Policy','no-referrer');
      next();
    });
    (app as NestExpressApplication).useBodyParser('raw',{type:['image/jpeg','image/png'],limit:'5mb',inflate:false});
    // A valid 500-physical-unit entry can exceed Express's ordinary 100 KiB JSON cap.
    // Scope the larger bounded parser to stock inward and purchase draft writes; retain the
    // ordinary cap for every other JSON endpoint. Unsupported content stays rejected.
    (app as NestExpressApplication).useBodyParser('json',{limit:'1mb',inflate:false,type:(req:{method?:string;url?:string;headers:Record<string,unknown>})=>((req.method==='POST'&&(['/api/v1/inventory/inward','/api/v1/purchases'].includes(req.url?.split('?')[0]??'')||/^\/api\/v1\/finance-do\/providers\/[0-9a-f-]{36}\/test-format$/i.test(req.url?.split('?')[0]??'')))||(req.method==='PATCH'&&/^\/api\/v1\/purchases\/[0-9a-f-]{36}$/i.test(req.url?.split('?')[0]??'')))&&typeof req.headers['content-type']==='string'&&/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'])});
    (app as NestExpressApplication).useBodyParser('json',{limit:'100kb'});
    // No client-supplied forwarded IP trusted by default. Explicit exact proxy IPs only.
    const proxies = (process.env.BEAHA_TRUSTED_PROXY_IPS ?? '').split(',').map(x=>x.trim()).filter(Boolean);
    if (proxies.some(x=>!isIP(x))) throw new ConfigError('Configure exact trusted proxy IP addresses.');
    if(proxies.length)server.set('trust proxy',proxies);
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new SafeHttpErrorFilter(app.get(HttpAdapterHost)));
    app.enableShutdownHooks();
    const webDist = fileURLToPath(new URL('../../../web/dist', import.meta.url));
    const indexHtml = path.join(webDist, 'index.html');
    if (existsSync(indexHtml)) {
      app.useStaticAssets(webDist);
      server.get('/{*path}', (req: { url?: string }, res: { sendFile(filePath: string): void }, next: () => void) => {
        if (req.url && /^\/api(?:\/|\?|$)/i.test(req.url)) return next();
        res.sendFile(indexHtml);
      });
    }
    await app.listen(config.port, config.host);
    console.info(JSON.stringify({at:new Date().toISOString(),severity:'info',category:'API_STARTED'}));
  } catch (error) {
    if (app) await app.close();
    else await Promise.all([db.destroy(),reportDb.destroy()]);
    throw error;
  }
}
main().catch((error: unknown) => {
  if (error && typeof error === 'object' && 'code' in error && error.code==='EADDRINUSE') operationDiagnostic('error','STARTUP_PORT_IN_USE',error);
  else if(error instanceof ConfigError){
    // ConfigError messages are fixed operator guidance in the config owner,
    // never connection strings, environment values or raw driver errors.
    operationDiagnostic('error','STARTUP_CONFIG_REQUIRED',error);
    console.error(JSON.stringify({at:new Date().toISOString(),severity:'error',category:'STARTUP_CONFIGURATION_GUIDANCE',message:error.message}));
  }else operationDiagnostic('error','STARTUP_FAILED',error);
  process.exitCode = 1;
});
