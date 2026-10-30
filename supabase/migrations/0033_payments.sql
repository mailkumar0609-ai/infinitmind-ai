-- 0033: payments (Razorpay). One row per checkout order; the price and the plan end date are set by the server when
-- the order is created (src/lib/payments.ts). confirm_payment() marks it paid and turns the plan on, once (the
-- checkout callback and the webhook may both call it). refund_payment() marks a full refund and recomputes the plan
-- from the student's other paid payments that are still running.
-- Students read their own payments; only the server (service role) writes. Rows are kept when an account is deleted
-- (student_id becomes null): payment records are needed for tax.

create table payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references auth.users(id) on delete set null,
  order_id text not null unique,
  payment_id text unique,
  plan text not null check (plan in ('plus', 'pro')),
  period text not null check (period in ('month', 'neet')),
  amount_paise int not null check (amount_paise > 0),
  plan_until timestamptz not null,
  status text not null default 'created' check (status in ('created', 'paid', 'refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz
);
create index payments_student_idx on payments (student_id, created_at desc);
alter table payments enable row level security;
create policy "student reads own payments" on payments for select to authenticated using (student_id = auth.uid());
revoke all on payments from anon, authenticated;
grant select on payments to authenticated;

create function confirm_payment(p_order text, p_payment text)
returns text language plpgsql security definer set search_path = public as $$
declare r payments;
begin
  update payments set status = 'paid', payment_id = p_payment, paid_at = now()
   where order_id = p_order and status = 'created'
  returning * into r;
  if not found then
    return case when exists (select 1 from payments where order_id = p_order) then 'already' else 'unknown' end;
  end if;
  if r.student_id is not null then
    update profiles set plan = r.plan, plan_until = r.plan_until where id = r.student_id;
  end if;
  return 'ok';
end $$;

create function refund_payment(p_payment text)
returns text language plpgsql security definer set search_path = public as $$
declare r payments; v_plan text; v_until timestamptz;
begin
  update payments set status = 'refunded', refunded_at = now()
   where payment_id = p_payment and status = 'paid'
  returning * into r;
  if not found then return 'unknown'; end if;
  if r.student_id is not null then
    select plan, plan_until into v_plan, v_until from payments
     where student_id = r.student_id and status = 'paid' and plan_until > now()
     order by plan_until desc limit 1;
    update profiles set plan = coalesce(v_plan, 'free'), plan_until = v_until where id = r.student_id;
  end if;
  return 'ok';
end $$;

revoke execute on function confirm_payment(text, text) from public, anon, authenticated;
revoke execute on function refund_payment(text) from public, anon, authenticated;
grant execute on function confirm_payment(text, text) to service_role;
grant execute on function refund_payment(text) to service_role;
