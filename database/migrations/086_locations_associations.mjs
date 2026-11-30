// BE02 US004: optional service associations only; no implicit grants or stock movement.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE locations_warehouse_association (
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 warehouse_id uuid NOT NULL,
 warehouse_type text NOT NULL DEFAULT 'WAREHOUSE' CHECK(warehouse_type='WAREHOUSE'),
 linked boolean NOT NULL DEFAULT true,
 PRIMARY KEY(branch_id,warehouse_id),
 CHECK(branch_id<>warehouse_id),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,warehouse_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT
);
CREATE INDEX locations_association_reverse ON locations_warehouse_association(warehouse_id,linked,branch_id);
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('locations.associations.manage','Manage branch and warehouse associations','locations','Locations','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Location association recovery requires approved forward fix or restore.');}
