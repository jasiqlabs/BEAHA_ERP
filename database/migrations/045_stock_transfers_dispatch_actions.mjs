// BE09 US001 delivered actions. Receipt/history actions are introduced by their own stories.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('stock_transfers.view','View stock transfers','stock_transfers','Stock transfers','view',true,'location',false),
('stock_transfers.create','Create stock transfer drafts','stock_transfers','Stock transfers','create',true,'location',false),
('stock_transfers.edit','Edit stock transfer drafts','stock_transfers','Stock transfers','edit',true,'location',false),
('stock_transfers.dispatch','Dispatch stock transfers','stock_transfers','Stock transfers','action',true,'location',true);
-- No implicit new grants to ordinary users. Explicit role and location administration required.
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
CREATE INDEX inventory_movement_transfer_source ON inventory_movement(source_ref,source_kind,line_ref) WHERE source_kind IN ('STN_DISPATCH','STN_RECEIPT');
`);}
export async function down(){throw new Error('Stock transfer action rollback requires approved recovery.');}
