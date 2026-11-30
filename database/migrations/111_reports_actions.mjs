// BE21: read-only report actions, preserving existing role and location assignments.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('reports.sales.view','View Sales','reporting','Sales','view',true,'location',false),
 ('reports.customer_sales.view','View Customer-wise sales','reporting','Customer-wise sales','view',true,'location',false),
 ('reports.purchase.view','View Purchases','reporting','Purchases','view',true,'location',false),
 ('reports.supplier_purchase.view','View Supplier-wise purchases','reporting','Supplier-wise purchases','view',true,'location',false),
 ('reports.sales_return.view','View Sales returns','reporting','Sales returns','view',true,'location',false),
 ('reports.purchase_return.view','View Purchase returns','reporting','Purchase returns','view',true,'location',false),
 ('reports.product_inventory.view','View Product inventory','reporting','Product inventory','view',true,'location',false),
 ('reports.branch_stock.view','View Branch stock','reporting','Branch stock','view',true,'location',false),
 ('reports.warehouse_stock.view','View Warehouse stock','reporting','Warehouse stock','view',true,'location',false),
 ('reports.stock_transfer.view','View Stock transfers','reporting','Stock transfers','view',true,'location',false),
 ('reports.payment_mode.view','View Payment modes','reporting','Payment modes','view',true,'location',false),
 ('reports.finance_do.view','View Finance DO','reporting','Finance DO','view',true,'location',true),
 ('reports.wallet.view','View Customer wallet','reporting','Customer wallet','view',true,'location',true),
 ('reports.gst.view','View GST summary','reporting','GST summary','view',true,'location',true),
 ('reports.non_gst.view','View Non-GST summary','reporting','Non-GST summary','view',true,'location',true),
 ('reports.estimate.view','View Estimates','reporting','Estimates','view',true,'location',false),
 ('reports.delivery.view','View Delivery bookings','reporting','Delivery bookings','view',true,'location',false),
 ('reports.leads.view','View Leads','reporting','Leads','view',true,'location',false),
 ('reports.complaints.view','View Complaints','reporting','Complaints','view',true,'location',false),
 ('reports.attendance.view','View Attendance','reporting','Attendance','view',true,'location',false);
-- BRD section 5 / PRD D02: only untouched, never-assigned ordinary defaults.
-- Explicit accountant report view rights are not payment, wallet-credit, finance-posting or cost grants.
WITH defaults(template_key,action_key) AS (VALUES
 ('admin_general_manager','reports.sales.view'),
 ('admin_general_manager','reports.customer_sales.view'),
 ('admin_general_manager','reports.purchase.view'),
 ('admin_general_manager','reports.supplier_purchase.view'),
 ('admin_general_manager','reports.sales_return.view'),
 ('admin_general_manager','reports.purchase_return.view'),
 ('admin_general_manager','reports.product_inventory.view'),
 ('admin_general_manager','reports.branch_stock.view'),
 ('admin_general_manager','reports.warehouse_stock.view'),
 ('admin_general_manager','reports.stock_transfer.view'),
 ('admin_general_manager','reports.estimate.view'),
 ('admin_general_manager','reports.delivery.view'),
 ('admin_general_manager','reports.leads.view'),
 ('admin_general_manager','reports.complaints.view'),
 ('admin_general_manager','reports.attendance.view'),
 ('branch_manager','reports.sales.view'),
 ('branch_manager','reports.customer_sales.view'),
 ('branch_manager','reports.purchase.view'),
 ('branch_manager','reports.supplier_purchase.view'),
 ('branch_manager','reports.sales_return.view'),
 ('branch_manager','reports.purchase_return.view'),
 ('branch_manager','reports.product_inventory.view'),
 ('branch_manager','reports.branch_stock.view'),
 ('branch_manager','reports.stock_transfer.view'),
 ('branch_manager','reports.estimate.view'),
 ('branch_manager','reports.delivery.view'),
 ('branch_manager','reports.leads.view'),
 ('branch_manager','reports.complaints.view'),
 ('branch_manager','reports.attendance.view'),
 ('accountant','reports.sales.view'),
 ('accountant','reports.customer_sales.view'),
 ('accountant','reports.purchase.view'),
 ('accountant','reports.supplier_purchase.view'),
 ('accountant','reports.payment_mode.view'),
 ('accountant','reports.finance_do.view'),
 ('accountant','reports.wallet.view'))
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,d.action_key FROM defaults d
 JOIN identity_roles r ON r.template_key=d.template_key
 JOIN identity_actions a ON a.action_key=d.action_key AND a.delivered AND a.scope_kind='location'
 WHERE r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1
 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Report permission recovery requires approved forward fix or restore.');}
