-- Behavioural tests for tenant isolation, role permissions and booking rules.
-- Run with supabase/tests/run.sh. Any failed expectation aborts with an error.
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned

create schema t;
grant usage on schema t to authenticated, anon;

-- act as a signed-in user for the rest of the transaction
create function t.login(p_email text) returns void language plpgsql as $$
declare v uuid;
begin
  select id into v from auth.users where email = p_email;
  if v is null then raise exception 'no such test user %', p_email; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated', 'email', p_email)::text, true);
  execute 'set local role authenticated';
end $$;

create function t.logout() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

-- run a statement that must be rejected
create function t.denied(p_sql text, p_label text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute p_sql;
    get diagnostics n = row_count;
  exception when others then
    raise notice 'ok   - % (rejected: %)', p_label, sqlstate;
    return;
  end;
  if n = 0 then
    raise notice 'ok   - % (0 rows affected)', p_label;
  else
    raise exception 'FAIL - %: statement succeeded on % row(s)', p_label, n;
  end if;
end $$;

create function t.eq(actual bigint, expected bigint, p_label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL - %: expected %, got %', p_label, expected, actual;
  end if;
  raise notice 'ok   - %', p_label;
end $$;
grant execute on all functions in schema t to authenticated, anon;

-- ── fixtures ────────────────────────────────────────────────────────────────
insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values
  ('azren@a.test',   now(), '{"full_name":"Azren"}'),
  ('admin@a.test',   now(), '{}'),
  ('manager@a.test', now(), '{}'),
  ('cleaner@a.test', now(), '{}'),
  ('cleaner2@a.test', now(), '{}'),
  ('unconfirmed@a.test', null, '{}'),
  ('siti@b.test',    now(), '{"full_name":"Siti"}');

select t.eq((select count(*) from public.profiles), 7, 'profile row created for every auth user');

-- ── sign-up: each owner creates a business ─────────────────────────────────
begin;
select t.login('azren@a.test');
select public.create_business('Azren Hospitality Group');
select t.eq((select count(*) from public.businesses), 1, 'owner A sees exactly one business');
select t.eq((select count(*) from public.staff where role = 'owner' and user_id is not null), 1, 'owner staff row linked');
select t.denied($$select public.create_business('Second')$$, 'one business per user');
select t.logout();
commit;

begin;
select t.login('siti@b.test');
select public.create_business('Siti Stays');
select t.eq((select count(*) from public.businesses), 1, 'owner B sees only her own business');
select t.logout();
commit;

create table t.ids as
select (select id from public.businesses where name = 'Azren Hospitality Group') as biz_a,
       (select id from public.businesses where name = 'Siti Stays') as biz_b;
grant select on t.ids to authenticated;

-- ── plan: cannot be changed from the client; property limit enforced ───────
begin;
select t.login('azren@a.test');
select t.denied($$update public.businesses set plan = 'business'$$, 'client cannot change its own plan');
select t.denied($$update public.businesses set created_by = gen_random_uuid()$$, 'client cannot change created_by');
update public.businesses set name = 'Azren Hospitality Group', phone = '+60123456789';
insert into public.properties (business_id, name) select biz_a, 'Cameron Highland Villa' from t.ids;
select t.denied($$insert into public.properties (business_id, name) select biz_a, 'Second' from t.ids$$, 'free plan stops at 1 property');
select t.logout();
commit;

-- billing backend upgrades the plan
update public.businesses set plan = 'business' where name = 'Azren Hospitality Group';

begin;
select t.login('azren@a.test');
insert into public.properties (business_id, name) select biz_a, 'The Mossy Cottage' from t.ids;
select t.eq((select count(*) from public.properties), 2, 'business plan allows more properties');
insert into public.guests (business_id, full_name, phone) select biz_a, 'Nur Aisyah', '+60111111111' from t.ids;
-- staff invitations
insert into public.staff (business_id, full_name, email, role) select biz_a, 'Admin', 'admin@a.test', 'admin' from t.ids;
insert into public.staff (business_id, full_name, email, role) select biz_a, 'Manager', 'manager@a.test', 'manager' from t.ids;
insert into public.staff (business_id, full_name, email, role) select biz_a, 'Cleaner', 'cleaner@a.test', 'cleaner' from t.ids;
insert into public.staff (business_id, full_name, email, role) select biz_a, 'Cleaner 2', 'cleaner2@a.test', 'cleaner' from t.ids;
insert into public.staff (business_id, full_name, email, role) select biz_a, 'Pending', 'unconfirmed@a.test', 'manager' from t.ids;
select t.logout();
commit;

begin; select t.login('siti@b.test');
insert into public.properties (business_id, name) select biz_b, 'Siti Chalet' from t.ids;
insert into public.guests (business_id, full_name) select biz_b, 'Guest of B' from t.ids;
select t.logout(); commit;

create table t.ref as
select (select id from public.properties where name = 'Cameron Highland Villa') as villa,
       (select id from public.properties where name = 'The Mossy Cottage') as cottage,
       (select id from public.properties where name = 'Siti Chalet') as chalet_b,
       (select id from public.guests where full_name = 'Nur Aisyah') as guest_a,
       (select id from public.guests where full_name = 'Guest of B') as guest_b,
       (select id from public.staff where email = 'cleaner@a.test') as cleaner_staff,
       (select id from public.staff where email = 'cleaner2@a.test') as cleaner2_staff;
grant select on t.ref to authenticated;

-- ── staff invitations ──────────────────────────────────────────────────────
begin; select t.login('admin@a.test');
select t.eq((select public.accept_staff_invite())::int, 1, 'admin accepts invitation'); select t.logout(); commit;
begin; select t.login('manager@a.test');
select t.eq((select public.accept_staff_invite())::int, 1, 'manager accepts invitation'); select t.logout(); commit;
begin; select t.login('cleaner@a.test');
select t.eq((select public.accept_staff_invite())::int, 1, 'cleaner accepts invitation'); select t.logout(); commit;
begin; select t.login('cleaner2@a.test');
select t.eq((select public.accept_staff_invite())::int, 1, 'second cleaner accepts invitation'); select t.logout(); commit;
begin; select t.login('unconfirmed@a.test');
select t.eq((select public.accept_staff_invite())::int, 0, 'unconfirmed e-mail cannot claim an invitation');
select t.eq((select count(*) from public.businesses), 0, 'unconfirmed user sees no business');
select t.logout(); commit;

-- ── tenant isolation ───────────────────────────────────────────────────────
begin; select t.login('siti@b.test');
select t.eq((select count(*) from public.properties), 1, 'B sees only its own property');
select t.eq((select count(*) from public.guests), 1, 'B sees only its own guest');
select t.eq((select count(*) from public.staff), 1, 'B sees only its own staff');
select t.eq((select count(*) from public.memberships), 1, 'B sees only its own membership');
select t.denied($$update public.properties set name = 'hacked' where id = (select villa from t.ref)$$, 'B cannot update A''s property');
select t.denied($$delete from public.guests where id = (select guest_a from t.ref)$$, 'B cannot delete A''s guest');
select t.denied($$insert into public.guests (business_id, full_name) select biz_a, 'planted' from t.ids$$, 'B cannot insert into A''s business');
select t.denied($$insert into public.bookings (business_id, property_id, guest_id, check_in, check_out)
                  select biz_b, villa, guest_b, date '2027-01-10', date '2027-01-12' from t.ids, t.ref$$,
                'B cannot book A''s property under its own business (composite FK)');
select t.denied($$insert into public.bookings (business_id, property_id, guest_id, check_in, check_out)
                  select biz_b, chalet_b, guest_a, date '2027-01-10', date '2027-01-12' from t.ids, t.ref$$,
                'B cannot attach A''s guest to its booking (composite FK)');
select t.denied($$update public.businesses set name = 'hacked' where id = (select biz_a from t.ids)$$, 'B cannot rename A''s business');
select t.denied($$insert into public.memberships (business_id, user_id, role) select biz_a, auth.uid(), 'owner' from t.ids$$, 'B cannot grant itself membership of A');
select t.logout(); commit;

begin;
select set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
select t.denied($$select count(*) from public.properties$$, 'anonymous visitors cannot read properties');
select t.denied($$select public.create_business('x')$$, 'anonymous visitors cannot create a business');
reset role; commit;

-- ── bookings: overlap, blocked dates, references ───────────────────────────
begin; select t.login('manager@a.test');
insert into public.bookings (business_id, property_id, guest_id, check_in, check_out, status, accommodation_amount, total_amount, deposit_amount)
  select biz_a, villa, guest_a, date '2027-02-10', date '2027-02-13', 'confirmed', 900, 900, 300 from t.ids, t.ref;
select t.eq((select count(*) from public.bookings where reference ~ '^HP-2702-[0-9]{4}$'), 1, 'database issues the booking reference');
select t.denied($$insert into public.bookings (business_id, property_id, guest_id, check_in, check_out, status)
                  select biz_a, villa, guest_a, date '2027-02-12', date '2027-02-14', 'confirmed' from t.ids, t.ref$$,
                'overlapping confirmed booking is rejected');
-- back-to-back is fine: check-out day = next check-in day
insert into public.bookings (business_id, property_id, guest_id, check_in, check_out, status)
  select biz_a, villa, guest_a, date '2027-02-13', date '2027-02-15', 'confirmed' from t.ids, t.ref;
-- a pending enquiry may overlap…
insert into public.bookings (business_id, property_id, guest_id, check_in, check_out, status)
  select biz_a, villa, guest_a, date '2027-02-11', date '2027-02-12', 'pending' from t.ids, t.ref;
-- …but cannot be confirmed while the dates are taken
select t.denied($$update public.bookings set status = 'confirmed' where status = 'pending'$$, 'pending booking cannot be confirmed onto taken dates');
-- same dates on another property are fine
insert into public.bookings (business_id, property_id, guest_id, check_in, check_out, status)
  select biz_a, cottage, guest_a, date '2027-02-10', date '2027-02-13', 'confirmed' from t.ids, t.ref;
select t.denied($$insert into public.bookings (business_id, property_id, guest_id, check_in, check_out)
                  select biz_a, villa, guest_a, date '2027-03-05', date '2027-03-05' from t.ids, t.ref$$, 'check-out must be after check-in');
select t.denied($$insert into public.bookings (business_id, property_id, guest_id, check_in, check_out, accommodation_amount, total_amount)
                  select biz_a, villa, guest_a, date '2027-03-05', date '2027-03-06', 100, 999 from t.ids, t.ref$$, 'total must equal its parts');
insert into public.blocked_dates (business_id, property_id, start_date, end_date, reason)
  select biz_a, villa, date '2027-04-01', date '2027-04-05', 'Renovation' from t.ids, t.ref;
select t.denied($$insert into public.bookings (business_id, property_id, guest_id, check_in, check_out, status)
                  select biz_a, villa, guest_a, date '2027-04-03', date '2027-04-06', 'confirmed' from t.ids, t.ref$$, 'cannot confirm a booking on blocked dates');
select t.denied($$insert into public.blocked_dates (business_id, property_id, start_date, end_date)
                  select biz_a, villa, date '2027-02-11', date '2027-02-12' from t.ids, t.ref$$, 'cannot block dates that hold a confirmed booking');
select t.denied($$delete from public.properties where id = (select villa from t.ref)$$, 'manager cannot delete properties');
select t.denied($$insert into public.properties (business_id, name) select biz_a, 'Mgr' from t.ids$$, 'manager cannot add properties');
select t.denied($$insert into public.staff (business_id, full_name, role) select biz_a, 'x', 'cleaner' from t.ids$$, 'manager cannot add staff');
select t.eq((select count(*) from public.invoices), 0, 'manager sees no invoices');
select t.logout(); commit;

begin; select t.login('azren@a.test');
select t.denied($$delete from public.properties where id = (select villa from t.ref)$$, 'a property with bookings cannot be deleted');
select t.denied($$delete from public.guests where id = (select guest_a from t.ref)$$, 'a guest with bookings cannot be deleted');
select t.logout(); commit;

-- ── payments: verification is reserved for owner / admin ───────────────────
begin; select t.login('manager@a.test');
insert into public.payments (business_id, booking_id, type, amount, method, paid_at, verified, verified_by)
  select biz_a, (select id from public.bookings where check_in = date '2027-02-10' and property_id = villa), 'deposit', 300, 'duitnow', current_date, true, 'Manager'
  from t.ids, t.ref;
select t.eq((select count(*) from public.payments where verified), 0, 'manager cannot insert a payment as verified');
select t.denied($$update public.payments set verified = true, verified_by = 'Manager'$$, 'manager cannot verify a payment');
select t.logout(); commit;

begin; select t.login('admin@a.test');
update public.payments set verified = true, verified_by = 'Admin';
select t.eq((select count(*) from public.payments where verified and verified_by = 'Admin'), 1, 'admin verifies the payment');
select t.logout(); commit;

begin; select t.login('manager@a.test');
update public.payments set amount = 350;
select t.eq((select count(*) from public.payments where verified), 0, 'editing the amount clears verification');
select t.logout(); commit;

-- ── cleaner: only assigned tasks, no personal or financial data ────────────
begin; select t.login('manager@a.test');
insert into public.housekeeping_tasks (business_id, property_id, due_date, assignee_id)
  select biz_a, villa, date '2027-02-13', cleaner_staff from t.ids, t.ref;
insert into public.housekeeping_tasks (business_id, property_id, due_date, assignee_id)
  select biz_a, cottage, date '2027-02-13', cleaner2_staff from t.ids, t.ref;
select t.logout(); commit;

begin; select t.login('cleaner@a.test');
select t.eq((select count(*) from public.housekeeping_tasks), 1, 'cleaner sees only the task assigned to them');
select t.eq((select count(*) from public.properties), 2, 'cleaner can see property names');
select t.eq((select count(*) from public.guests), 0, 'cleaner sees no guests');
select t.eq((select count(*) from public.bookings), 0, 'cleaner sees no bookings');
select t.eq((select count(*) from public.payments), 0, 'cleaner sees no payments');
select t.eq((select count(*) from public.expenses), 0, 'cleaner sees no expenses');
select t.eq((select count(*) from public.staff), 1, 'cleaner sees only their own staff row');
update public.housekeeping_tasks set status = 'completed', notes = 'done';
select t.eq((select count(*) from public.housekeeping_tasks where status = 'completed' and completed_at is not null), 1, 'cleaner completes their task');
select t.denied($$update public.housekeeping_tasks set assignee_id = (select cleaner2_staff from t.ref)$$, 'cleaner cannot reassign a task');
select t.denied($$update public.housekeeping_tasks set due_date = date '2027-03-01'$$, 'cleaner cannot reschedule a task');
select t.denied($$delete from public.housekeeping_tasks$$, 'cleaner cannot delete tasks');
select t.denied($$insert into public.housekeeping_tasks (business_id, property_id, due_date) select biz_a, villa, current_date from t.ids, t.ref$$, 'cleaner cannot create tasks');
insert into public.maintenance_issues (business_id, property_id, title) select biz_a, villa, 'Leaking tap' from t.ids, t.ref;
select t.denied($$insert into public.maintenance_issues (business_id, property_id, title, status, actual_cost)
                  select biz_a, villa, 'Fake', 'resolved', 500 from t.ids, t.ref$$, 'cleaner cannot file an already-costed issue');
select t.denied($$update public.maintenance_issues set actual_cost = 999$$, 'cleaner cannot edit maintenance costs');
select t.denied($$insert into public.expenses (business_id, category, amount, date) select biz_a, 'other', 10, current_date from t.ids$$, 'cleaner cannot record expenses');
select t.denied($$update public.staff set role = 'owner'$$, 'cleaner cannot promote themselves');
select t.logout(); commit;

-- ── staff administration ───────────────────────────────────────────────────
begin; select t.login('admin@a.test');
select t.denied($$update public.staff set role = 'admin' where email = 'manager@a.test'$$, 'admin cannot grant the admin role');
select t.denied($$update public.staff set role = 'cleaner' where email = 'azren@a.test'$$, 'admin cannot demote the owner');
select t.denied($$delete from public.staff where email = 'azren@a.test'$$, 'admin cannot remove the owner');
select t.denied($$update public.staff set user_id = auth.uid() where email = 'unconfirmed@a.test'$$, 'staff logins cannot be re-pointed by hand');
select t.logout(); commit;

begin; select t.login('azren@a.test');
update public.staff set role = 'cleaner' where email = 'manager@a.test';
select t.eq((select count(*) from public.memberships where role = 'cleaner'), 3, 'role change reaches the membership');
update public.staff set active = false where email = 'cleaner2@a.test';
select t.eq((select count(*) from public.memberships), 4, 'deactivating staff removes their access');
select t.denied($$delete from public.staff where user_id = auth.uid()$$, 'owner cannot remove themselves');
select t.logout(); commit;

begin; select t.login('cleaner2@a.test');
select t.eq((select count(*) from public.properties), 0, 'deactivated staff member sees nothing');
select t.logout(); commit;

-- ── storage: only your own business folder ─────────────────────────────────
begin; select t.login('azren@a.test');
insert into storage.objects (bucket_id, name) select 'media', biz_a::text || '/properties/a.webp' from t.ids;
select t.denied($$insert into storage.objects (bucket_id, name) select 'media', biz_b::text || '/properties/a.webp' from t.ids$$, 'cannot upload into another business''s folder');
select t.logout(); commit;

\echo
\echo ALL TESTS PASSED
