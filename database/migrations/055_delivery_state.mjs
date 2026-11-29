export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE delivery_operation DROP CONSTRAINT delivery_operation_target_check;
ALTER TABLE delivery_operation ADD CONSTRAINT delivery_operation_target_check CHECK((action_key='delivery.types.manage' AND type_id IS NOT NULL AND booking_id IS NULL AND branch_id IS NULL)
 OR (action_key IN ('delivery.bookings.create','delivery.bookings.edit','delivery.bookings.dispatch','delivery.bookings.deliver') AND type_id IS NULL AND booking_id IS NOT NULL AND branch_id IS NOT NULL));
CREATE OR REPLACE FUNCTION delivery_booking_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE h delivery_status_history; expected_action text; o delivery_operation;
BEGIN
 IF TG_OP='INSERT' THEN expected_action:='delivery.bookings.create';
 ELSIF OLD.state=NEW.state THEN expected_action:='delivery.bookings.edit';
 ELSIF NEW.state='DISPATCHED' THEN expected_action:='delivery.bookings.dispatch';
 ELSE expected_action:='delivery.bookings.deliver'; END IF;
 SELECT * INTO h FROM delivery_status_history WHERE booking_id=NEW.id AND to_state=NEW.state;
 IF h.id IS NULL OR (NEW.state='PENDING' AND h.actor_id<>NEW.created_by) THEN RAISE EXCEPTION 'Delivery booking lacks matching history' USING ERRCODE='23514'; END IF;
 SELECT op.* INTO o FROM delivery_operation op JOIN delivery_audit a USING(actor_id,action_key,request_key)
 WHERE op.booking_id=NEW.id AND op.branch_id=NEW.branch_id AND op.result_version=NEW.version AND op.action_key=expected_action
 AND a.target_kind='BOOKING' AND a.target_ref=NEW.id AND a.branch_id=NEW.branch_id;
 IF o.booking_id IS NULL OR (expected_action<>'delivery.bookings.edit' AND o.actor_id<>h.actor_id)
 THEN RAISE EXCEPTION 'Delivery booking lacks matching operation evidence' USING ERRCODE='23514'; END IF;
 IF NEW.photo_id IS NOT NULL AND NOT EXISTS(SELECT FROM delivery_photo WHERE id=NEW.photo_id AND branch_id=NEW.branch_id AND bound_booking_id=NEW.id AND bound_at IS NOT NULL AND deleted_at IS NULL)
 THEN RAISE EXCEPTION 'Delivery booking photo is not bound' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('delivery.bookings.dispatch','Dispatch booking','delivery','Bookings','action',true,'location',false),
('delivery.bookings.deliver','Mark delivered','delivery','Bookings','action',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Delivery state rollback requires approved recovery.');}
