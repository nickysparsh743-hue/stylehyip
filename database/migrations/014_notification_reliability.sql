-- Keep order lifecycle notifications idempotent and avoid duplicate legacy inserts.
-- Migration 008 owns notification creation through this database trigger; older
-- order helper functions used to insert a second, unkeyed row after the update.

create or replace function public.handle_order_notification_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare admin record;
begin
  if tg_op = 'INSERT' then
    if new.user_id is not null then
      perform public.create_notification(new.user_id,'Order placed','Your order '||new.order_reference||' was placed successfully.','order_placed',new.id,'order','order_placed:'||new.id::text,30);
    end if;
    for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
      perform public.create_notification(admin.id,'New order received','A new order '||new.order_reference||' was placed.','order_placed',new.id,'order','admin_order_placed:'||new.id::text,30);
    end loop;
    return new;
  end if;

  if new.payment_status is distinct from old.payment_status then
    if new.user_id is not null then
      if new.payment_status='paid' then
        perform public.create_notification(new.user_id,'Payment confirmed','Payment for order '||new.order_reference||' was verified.','payment_success',new.id,'order','payment_success:'||new.id::text,30);
      elsif new.payment_status='failed'
        and not (new.status='cancelled' and coalesce(new.cancellation_reason,'') like 'Automatically cancelled after seven unpaid days%') then
        perform public.create_notification(new.user_id,'Payment failed','Payment for order '||new.order_reference||' failed. You can retry payment.','payment_failed',new.id,'order','payment_failed:'||new.id::text,30);
      elsif new.payment_status='pending' then
        perform public.create_notification(new.user_id,'Payment initiated','A payment request was initiated for order '||new.order_reference||'.','payment_pending',new.id,'order','payment_initiated:'||new.id::text,30);
      elsif new.payment_status='awaiting_manual_verification' then
        perform public.create_notification(new.user_id,'Payment reference under review','Your M-Pesa reference for order '||new.order_reference||' is awaiting verification.','manual_payment_review',new.id,'order','manual_payment_review:'||new.id::text,30);
      end if;
    end if;
    if new.payment_status='paid' then
      for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
        perform public.create_notification(admin.id,'Payment received','A verified payment was received for order '||new.order_reference||'.','payment_success',new.id,'order','admin_payment_success:'||new.id::text,30);
      end loop;
    elsif new.payment_status='awaiting_manual_verification' then
      for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
        perform public.create_notification(admin.id,'M-Pesa reference needs review','A customer submitted an M-Pesa reference for order '||new.order_reference||'.','manual_payment_review',new.id,'order','admin_manual_payment_review:'||new.id::text,30);
      end loop;
    end if;
  end if;

  if new.status is distinct from old.status and new.user_id is not null then
    if new.status='confirmed' then
      perform public.create_notification(new.user_id,'Order confirmed','Payment is confirmed and order '||new.order_reference||' is confirmed.','order_confirmed',new.id,'order','order_confirmed:'||new.id::text,30);
    elsif new.status='processing' then
      perform public.create_notification(new.user_id,'Order processing','Order '||new.order_reference||' is now processing.','order_processing',new.id,'order','order_processing:'||new.id::text,30);
    elsif new.status='shipped' then
      perform public.create_notification(new.user_id,'Order shipped','Order '||new.order_reference||' has been shipped.','order_shipped',new.id,'order','order_shipped:'||new.id::text,30);
    elsif new.status='delivered' then
      perform public.create_notification(new.user_id,'Order delivered','Order '||new.order_reference||' was delivered.','order_delivered',new.id,'order','order_delivered:'||new.id::text,30);
    elsif new.status='cancelled' then
      if coalesce(new.cancellation_reason,'') like 'Automatically cancelled after seven unpaid days%' then
        perform public.create_notification(new.user_id,'Order expired','Order '||new.order_reference||' was automatically cancelled after 7 days without confirmed payment.','order_expired',new.id,'order','order_expired:'||new.id::text,30);
      else
        perform public.create_notification(new.user_id,'Order cancelled','Order '||new.order_reference||' was cancelled.','order_cancelled',new.id,'order','order_cancelled:'||new.id::text,30);
      end if;
    elsif new.status='refunded' then
      perform public.create_notification(new.user_id,'Refund update','A refund for order '||new.order_reference||' was initiated or completed.','refund_update',new.id,'order','refund:'||new.id::text,30);
    end if;
  end if;

  if new.status is distinct from old.status and new.status='cancelled' then
    for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
      perform public.create_notification(admin.id,'Order cancelled','Order '||new.order_reference||' was cancelled.','order_cancelled',new.id,'order','admin_order_cancelled:'||new.id::text,30);
    end loop;
  end if;

  if new.status is distinct from old.status and new.status='confirmed' then
    for admin in select id from public.profiles where lower(trim(role))='admin' and account_status='active' and is_active is distinct from false and deleted_at is null loop
      perform public.create_notification(admin.id,'Order confirmed','Payment and order confirmation completed for '||new.order_reference||'.','order_confirmed',new.id,'order','admin_order_confirmed:'||new.id::text,30);
    end loop;
  end if;
  return new;
end;
$$;

create or replace function public.cancel_customer_order(
  p_order_id uuid,
  p_user_id uuid,
  p_reason text default null
) returns boolean language plpgsql security definer set search_path=public as $$
declare ord public.orders%rowtype;
begin
  select * into ord from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if ord.user_id is distinct from p_user_id then raise exception 'You cannot cancel another customer''s order.'; end if;
  if ord.status in ('cancelled','refunded','shipped','delivered') then raise exception 'This order can no longer be cancelled.'; end if;
  if ord.payment_status='paid' and ord.status not in ('pending_payment','pending','processing') then raise exception 'This paid order has already progressed beyond cancellation.'; end if;

  perform public.release_order_stock(p_order_id,'Customer cancellation' || case when coalesce(trim(p_reason),'')<>'' then ': '||trim(p_reason) else '' end);
  update public.orders set status='cancelled', payment_status=case when payment_status='paid' then 'refunded' else 'unpaid' end,
    cancellation_reason=p_reason, cancelled_at=now(), updated_at=now()
  where id=p_order_id;
  perform public.log_order_activity(p_order_id,'customer_cancellation','Customer cancelled the order','customer',p_user_id,null,true,jsonb_build_object('reason',p_reason));
  return true;
end;
$$;

create or replace function public.expire_unpaid_orders()
returns integer language plpgsql security definer set search_path=public as $$
declare ord record; expired_count integer:=0;
begin
  for ord in select * from public.orders where payment_status in ('unpaid','pending','failed') and status not in ('cancelled','refunded','delivered') and expires_at<=now() for update loop
    perform public.release_order_stock(ord.id,'Automatic seven-day unpaid order expiration');
    update public.orders set status='cancelled',payment_status='failed',cancellation_reason='Automatically cancelled after seven unpaid days',cancelled_at=now(),updated_at=now() where id=ord.id;
    perform public.log_order_activity(ord.id,'automatic_cancellation','Automatically cancelled after seven unpaid days','system',null,null,true,'{}'::jsonb);
    expired_count:=expired_count+1;
  end loop;
  return expired_count;
end;
$$;