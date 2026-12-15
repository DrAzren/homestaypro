-- ════════════════════════════════════════════════════════════════════════════
-- HomestayPro — initial schema
--
-- Multi-tenant model
--   • A business is the tenant. Every data row carries business_id.
--   • memberships(business_id, user_id, role) says who may act for a business.
--   • Row Level Security is enabled on every table. The browser talks to the
--     database with the anon key + the signed-in user's JWT only, so these
--     policies (not the interface) decide what can be read or written.
--   • Child rows reference their parents with (id, business_id) composite
--     foreign keys, so a row can never point at another tenant's record.
--
-- Roles (mirrors src/lib/permissions.ts)
--   owner    everything, including billing
--   admin    everything except billing
--   manager  bookings, guests, payments, finance, housekeeping, maintenance
--   cleaner  own cleaning tasks, report maintenance issues
-- ════════════════════════════════════════════════════════════════════════════

-- Supabase keeps extensions in their own schema.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

-- ───────────────────────────── Core tables ─────────────────────────────

create table public.businesses (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (char_length(name) between 1 and 120),
  registration_no    text not null default '',
  phone              text not null default '',
  email              text not null default '',
  address            text not null default '',
  city               text not null default '',
  state              text not null default '',
  -- Changed only by the billing backend (service role). See column grants below.
  plan               text not null default 'free' check (plan in ('free', 'pro', 'business')),
  notification_prefs jsonb not null default '{
    "new_booking": true, "check_in_reminder": true, "payment_received": true,
    "payment_overdue": true, "housekeeping": true, "maintenance": true,
    "weekly_summary": false, "channel_email": true, "channel_whatsapp": false
  }'::jsonb,
  booking_seq        integer not null default 0,
  created_by         uuid not null references auth.users (id) on delete restrict,
  created_at         timestamptz not null default now()
);

create table public.memberships (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('owner', 'admin', 'manager', 'cleaner')),
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
-- MVP: one business per user.
create unique index memberships_one_business_per_user on public.memberships (user_id);

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  phone      text not null default '',
  language   text not null default 'en' check (language in ('en', 'ms')),
  created_at timestamptz not null default now()
);

create table public.staff (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  phone       text not null default '',
  email       text not null default '',
  role        text not null check (role in ('owner', 'admin', 'manager', 'cleaner')),
  active      boolean not null default true,
  -- Set by accept_staff_invite() when the invited person signs up with this e-mail.
  user_id     uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (id, business_id)
);
create index staff_business_idx on public.staff (business_id);
create unique index staff_one_row_per_user on public.staff (business_id, user_id) where user_id is not null;
create unique index staff_unique_email on public.staff (business_id, lower(email)) where email <> '';

create table public.properties (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 120),
  description      text not null default '',
  address          text not null default '',
  city             text not null default '',
  state            text not null default '',
  photos           text[] not null default '{}',
  max_guests       integer not null default 2 check (max_guests between 1 and 100),
  bedrooms         integer not null default 1 check (bedrooms between 0 and 50),
  bathrooms        integer not null default 1 check (bathrooms between 0 and 50),
  facilities       text[] not null default '{}',
  check_in_time    text not null default '15:00' check (check_in_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  check_out_time   text not null default '12:00' check (check_out_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  weekday_price    numeric(10, 2) not null default 0 check (weekday_price >= 0),
  weekend_price    numeric(10, 2) not null default 0 check (weekend_price >= 0),
  holiday_price    numeric(10, 2) not null default 0 check (holiday_price >= 0),
  cleaning_fee     numeric(10, 2) not null default 0 check (cleaning_fee >= 0),
  security_deposit numeric(10, 2) not null default 0 check (security_deposit >= 0),
  status           text not null default 'active' check (status in ('active', 'inactive', 'maintenance')),
  created_at       timestamptz not null default now(),
  unique (id, business_id)
);
create index properties_business_idx on public.properties (business_id);

create table public.guests (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  phone       text not null default '',
  email       text not null default '',
  country     text not null default 'Malaysia',
  preferences text not null default '',
  notes       text not null default '',
  created_at  timestamptz not null default now(),
  unique (id, business_id)
);
create index guests_business_idx on public.guests (business_id);

create table public.bookings (
  id                   uuid primary key default gen_random_uuid(),
  business_id          uuid not null references public.businesses (id) on delete cascade,
  reference            text not null default '',
  property_id          uuid not null,
  guest_id             uuid not null,
  check_in             date not null,
  check_out            date not null, -- exclusive: the guest leaves on this date
  guests_count         integer not null default 1 check (guests_count >= 1),
  source               text not null default 'direct'
                       check (source in ('whatsapp', 'airbnb', 'booking_com', 'agoda', 'facebook', 'direct', 'walk_in', 'other')),
  status               text not null default 'pending'
                       check (status in ('pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled')),
  accommodation_amount numeric(10, 2) not null default 0 check (accommodation_amount >= 0),
  cleaning_fee         numeric(10, 2) not null default 0 check (cleaning_fee >= 0),
  extra_charges        numeric(10, 2) not null default 0 check (extra_charges >= 0),
  total_amount         numeric(10, 2) not null default 0,
  deposit_amount       numeric(10, 2) not null default 0 check (deposit_amount >= 0),
  special_requests     text not null default '',
  internal_notes       text not null default '',
  cancelled_at         timestamptz,
  created_at           timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, reference),
  constraint bookings_dates_valid check (check_out > check_in),
  constraint bookings_total_matches check (total_amount = accommodation_amount + cleaning_fee + extra_charges),
  constraint bookings_deposit_within_total check (deposit_amount <= total_amount),
  constraint bookings_property_fk foreign key (property_id, business_id)
    references public.properties (id, business_id), -- a property with bookings cannot be deleted
  constraint bookings_guest_fk foreign key (guest_id, business_id)
    references public.guests (id, business_id),      -- nor a guest with bookings
  -- The rule that matters most: a property can never hold two overlapping stays
  -- that occupy it. Enforced here so no client, bug or race can double-book.
  constraint bookings_no_overlap exclude using gist (
    property_id with =,
    daterange(check_in, check_out, '[)') with &&
  ) where (status in ('confirmed', 'checked_in', 'checked_out'))
);
create index bookings_business_idx on public.bookings (business_id, check_in);
create index bookings_guest_idx on public.bookings (guest_id);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  booking_id  uuid not null,
  type        text not null check (type in ('deposit', 'balance', 'payment', 'refund')),
  amount      numeric(10, 2) not null check (amount > 0),
  method      text not null check (method in ('bank_transfer', 'duitnow', 'cash', 'card', 'online', 'other')),
  reference   text not null default '',
  paid_at     date not null,
  -- True only after an authorised user (owner/admin) or, later, a payment
  -- provider webhook confirms the money arrived. See payments_guard().
  verified    boolean not null default false,
  verified_by text,
  notes       text not null default '',
  created_at  timestamptz not null default now(),
  unique (id, business_id),
  constraint payments_booking_fk foreign key (booking_id, business_id)
    references public.bookings (id, business_id) on delete cascade
);
create index payments_business_idx on public.payments (business_id, paid_at);
create index payments_booking_idx on public.payments (booking_id);

create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  property_id uuid, -- null = business-wide overhead
  category    text not null check (category in ('electricity', 'water', 'internet', 'cleaning', 'laundry',
                                               'maintenance', 'salaries', 'rental', 'mortgage', 'supplies', 'other')),
  amount      numeric(10, 2) not null check (amount > 0),
  date        date not null,
  vendor      text not null default '',
  description text not null default '',
  created_at  timestamptz not null default now(),
  unique (id, business_id),
  constraint expenses_property_fk foreign key (property_id, business_id)
    references public.properties (id, business_id) on delete set null (property_id)
);
create index expenses_business_idx on public.expenses (business_id, date);

create table public.income_entries (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  property_id uuid,
  amount      numeric(10, 2) not null check (amount > 0),
  date        date not null,
  description text not null default '',
  created_at  timestamptz not null default now(),
  constraint income_property_fk foreign key (property_id, business_id)
    references public.properties (id, business_id) on delete set null (property_id)
);
create index income_business_idx on public.income_entries (business_id, date);

create table public.housekeeping_tasks (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  property_id   uuid not null,
  booking_id    uuid,
  due_date      date not null,
  assignee_id   uuid,
  checklist     jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  status        text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  completed_at  timestamptz,
  notes         text not null default '',
  photos_before text[] not null default '{}',
  photos_after  text[] not null default '{}',
  created_at    timestamptz not null default now(),
  constraint tasks_property_fk foreign key (property_id, business_id)
    references public.properties (id, business_id) on delete cascade,
  constraint tasks_booking_fk foreign key (booking_id, business_id)
    references public.bookings (id, business_id) on delete cascade,
  constraint tasks_assignee_fk foreign key (assignee_id, business_id)
    references public.staff (id, business_id) on delete set null (assignee_id)
);
create index tasks_business_idx on public.housekeeping_tasks (business_id, due_date);
-- A check-out produces exactly one cleaning task.
create unique index tasks_one_per_booking on public.housekeeping_tasks (booking_id) where booking_id is not null;

create table public.maintenance_issues (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  property_id    uuid not null,
  title          text not null check (char_length(title) between 1 and 160),
  description    text not null default '',
  photos         text[] not null default '{}',
  priority       text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  reported_at    date not null default current_date,
  estimated_cost numeric(10, 2) not null default 0 check (estimated_cost >= 0),
  actual_cost    numeric(10, 2) not null default 0 check (actual_cost >= 0),
  assignee       text not null default '',
  status         text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  resolved_at    date,
  expense_id     uuid,
  created_at     timestamptz not null default now(),
  constraint issues_property_fk foreign key (property_id, business_id)
    references public.properties (id, business_id) on delete cascade,
  constraint issues_expense_fk foreign key (expense_id, business_id)
    references public.expenses (id, business_id) on delete set null (expense_id)
);
create index issues_business_idx on public.maintenance_issues (business_id, reported_at);

create table public.blocked_dates (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  property_id uuid not null,
  start_date  date not null,
  end_date    date not null, -- exclusive
  reason      text not null default '',
  created_at  timestamptz not null default now(),
  constraint blocked_dates_valid check (end_date > start_date),
  constraint blocked_property_fk foreign key (property_id, business_id)
    references public.properties (id, business_id) on delete cascade
);
create index blocked_business_idx on public.blocked_dates (business_id, start_date);

-- Subscription invoices. Written only by the billing backend (service role).
create table public.invoices (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  date        date not null,
  plan        text not null check (plan in ('free', 'pro', 'business')),
  amount      numeric(10, 2) not null check (amount >= 0),
  status      text not null check (status in ('paid', 'open', 'void')),
  reference   text not null default '',
  created_at  timestamptz not null default now()
);
create index invoices_business_idx on public.invoices (business_id, date);

-- ───────────────────────── Authorisation helpers ─────────────────────────
-- SECURITY DEFINER so policies can read memberships without recursing into
-- the memberships policies. search_path is pinned and names are qualified.

create function public.current_role_in(b uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m
  where m.business_id = b and m.user_id = (select auth.uid())
$$;

create function public.has_role(b uuid, roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.business_id = b and m.user_id = (select auth.uid()) and m.role = any (roles)
  )
$$;

create function public.is_member(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.business_id = b and m.user_id = (select auth.uid())
  )
$$;

-- Staff row of the signed-in user inside a business (used for cleaner scoping).
create function public.my_staff_id(b uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.staff s
  where s.business_id = b and s.user_id = (select auth.uid()) and s.active
  limit 1
$$;

-- True for requests that carry an end-user JWT (anon / authenticated). The
-- billing backend (service role) and SQL console sessions are not restricted.
create function public.is_end_user() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'role'), '') in ('authenticated', 'anon')
$$;

-- ─────────────────────────── Account lifecycle ───────────────────────────

-- Keep a profile row for every auth user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Creates the caller's business and makes them its owner.
create function public.create_business(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_business uuid;
  v_name text := left(coalesce(nullif(btrim(p_name), ''), 'My Homestay Business'), 120);
  v_full_name text;
  v_email text;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships m where m.user_id = v_user) then
    raise exception 'This user already belongs to a business account.' using errcode = 'P0001';
  end if;

  select coalesce(nullif(p.full_name, ''), split_part(u.email, '@', 1), 'Owner'), coalesce(u.email, '')
    into v_full_name, v_email
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = v_user;

  insert into public.businesses (name, email, created_by)
  values (v_name, coalesce(v_email, ''), v_user)
  returning id into v_business;

  insert into public.memberships (business_id, user_id, role) values (v_business, v_user, 'owner');
  perform set_config('homestaypro.trusted', '1', true);
  insert into public.staff (business_id, full_name, email, role, user_id)
  values (v_business, coalesce(v_full_name, 'Owner'), coalesce(v_email, ''), 'owner', v_user);
  perform set_config('homestaypro.trusted', '', true);

  return v_business;
end;
$$;

-- Links the caller to a business that added their (confirmed) e-mail as staff.
-- Returns true when an invitation was accepted.
create function public.accept_staff_invite() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_email text;
  v_staff public.staff%rowtype;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships m where m.user_id = v_user) then
    return false;
  end if;

  -- Only a confirmed address counts: otherwise anyone could sign up with a
  -- colleague's e-mail and walk into their employer's account.
  select lower(u.email) into v_email
  from auth.users u
  where u.id = v_user and u.email_confirmed_at is not null;
  if v_email is null then
    return false;
  end if;

  select s.* into v_staff
  from public.staff s
  where lower(s.email) = v_email and s.user_id is null and s.active and s.role <> 'owner'
  order by s.created_at
  limit 1
  for update;
  if not found then
    return false;
  end if;

  insert into public.memberships (business_id, user_id, role)
  values (v_staff.business_id, v_user, v_staff.role);
  perform set_config('homestaypro.trusted', '1', true);
  update public.staff set user_id = v_user where id = v_staff.id;
  perform set_config('homestaypro.trusted', '', true);
  return true;
end;
$$;

-- ───────────────────────────── Business rules ─────────────────────────────

-- Plan limits on the number of properties.
create function public.enforce_property_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  select b.plan into v_plan from public.businesses b where b.id = new.business_id for update;
  v_limit := case v_plan when 'business' then 10 when 'pro' then 3 else 1 end;
  select count(*) into v_count from public.properties p where p.business_id = new.business_id;
  if v_count >= v_limit then
    raise exception 'Your plan allows up to % properties. Upgrade to add more.', v_limit using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger properties_plan_limit
  before insert on public.properties
  for each row execute function public.enforce_property_limit();

-- Booking references are issued by the database (HP-YYMM-0001) so two people
-- creating bookings at the same moment can never receive the same one.
create function public.assign_booking_reference() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_seq integer;
begin
  update public.businesses set booking_seq = booking_seq + 1
  where id = new.business_id
  returning booking_seq into v_seq;
  new.reference := 'HP-' || to_char(new.check_in, 'YYMM') || '-' || lpad(v_seq::text, 4, '0');
  return new;
end;
$$;

create trigger bookings_reference
  before insert on public.bookings
  for each row execute function public.assign_booking_reference();

create function public.bookings_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.reference := old.reference;
  end if;
  if new.status = 'cancelled' and new.cancelled_at is null then
    new.cancelled_at := now();
  elsif new.status <> 'cancelled' then
    new.cancelled_at := null;
  end if;
  -- Occupying stays cannot sit on dates the owner has blocked.
  if new.status in ('confirmed', 'checked_in', 'checked_out') and exists (
    select 1 from public.blocked_dates d
    where d.property_id = new.property_id
      and daterange(d.start_date, d.end_date, '[)') && daterange(new.check_in, new.check_out, '[)')
  ) then
    raise exception 'These dates are blocked for this property.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger bookings_guard
  before insert or update on public.bookings
  for each row execute function public.bookings_guard();

create function public.blocked_dates_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.bookings b
    where b.property_id = new.property_id
      and b.status in ('confirmed', 'checked_in', 'checked_out')
      and daterange(b.check_in, b.check_out, '[)') && daterange(new.start_date, new.end_date, '[)')
  ) then
    raise exception 'A confirmed booking already occupies these dates.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger blocked_dates_guard
  before insert or update on public.blocked_dates
  for each row execute function public.blocked_dates_guard();

-- Payments: only owners and admins may mark a payment as verified, and any
-- change to what was paid clears an earlier verification.
create function public.payments_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_can_verify boolean := not public.is_end_user() or public.has_role(new.business_id, array['owner', 'admin']);
begin
  if tg_op = 'INSERT' then
    if not v_can_verify then
      new.verified := false;
      new.verified_by := null;
    end if;
  else
    if (new.verified, new.verified_by) is distinct from (old.verified, old.verified_by) and not v_can_verify then
      raise exception 'Only an owner or admin can verify payments.' using errcode = '42501';
    end if;
    if (new.amount, new.type, new.method, new.paid_at, new.booking_id)
         is distinct from (old.amount, old.type, old.method, old.paid_at, old.booking_id)
       and new.verified and old.verified then
      new.verified := false;
      new.verified_by := null;
    end if;
  end if;
  if not new.verified then
    new.verified_by := null;
  end if;
  return new;
end;
$$;

create trigger payments_guard
  before insert or update on public.payments
  for each row execute function public.payments_guard();

-- Cleaners may work on a task (status, checklist, notes, photos) but not
-- re-plan it.
create function public.tasks_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_end_user() and public.current_role_in(new.business_id) = 'cleaner'
     and (new.property_id, new.booking_id, new.assignee_id, new.due_date)
         is distinct from (old.property_id, old.booking_id, old.assignee_id, old.due_date) then
    raise exception 'Cleaners cannot reassign or reschedule tasks.' using errcode = '42501';
  end if;
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_guard
  before update on public.housekeeping_tasks
  for each row execute function public.tasks_guard();

-- Staff ↔ membership consistency, and protection of the account owner.
create function public.staff_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_role text;
  v_creator uuid;
begin
  -- The billing backend, the SQL console and this file's own account
  -- functions (create_business, accept_staff_invite) are trusted.
  if not public.is_end_user() or coalesce(current_setting('homestaypro.trusted', true), '') = '1' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    v_actor_role := public.current_role_in(old.business_id);
    select b.created_by into v_creator from public.businesses b where b.id = old.business_id;
    if old.user_id is not null and old.user_id = v_creator then
      raise exception 'The account owner cannot be removed.' using errcode = 'P0001';
    end if;
    if old.role in ('owner', 'admin') and v_actor_role is distinct from 'owner' then
      raise exception 'Only the owner can remove an owner or admin.' using errcode = '42501';
    end if;
    return old;
  end if;

  v_actor_role := public.current_role_in(new.business_id);
  select b.created_by into v_creator from public.businesses b where b.id = new.business_id;

  -- Linking a person to a login happens only through accept_staff_invite().
  if tg_op = 'INSERT' then
    new.user_id := null;
  elsif new.user_id is distinct from old.user_id then
    raise exception 'Staff logins are linked automatically when the invited person signs up.' using errcode = '42501';
  end if;

  if new.role in ('owner', 'admin') and v_actor_role is distinct from 'owner'
     and (tg_op = 'INSERT' or new.role is distinct from old.role) then
    raise exception 'Only the owner can grant the owner or admin role.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if old.role in ('owner', 'admin') and v_actor_role is distinct from 'owner'
       and (new.role, new.active, new.email) is distinct from (old.role, old.active, old.email) then
      raise exception 'Only the owner can change an owner or admin.' using errcode = '42501';
    end if;
    if old.user_id = v_creator and (new.role <> 'owner' or not new.active) then
      raise exception 'The account owner must stay an active owner.' using errcode = 'P0001';
    end if;
    -- A changed e-mail is a new invitation, not a way to redirect an existing login.
    if lower(new.email) is distinct from lower(old.email) and old.user_id is not null then
      raise exception 'This person has already signed in. Remove them and add the new address instead.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger staff_guard
  before insert or update or delete on public.staff
  for each row execute function public.staff_guard();

create function public.staff_sync_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.user_id is not null then
      delete from public.memberships m where m.business_id = old.business_id and m.user_id = old.user_id;
    end if;
    return old;
  end if;
  if new.user_id is not null then
    if new.active then
      insert into public.memberships (business_id, user_id, role)
      values (new.business_id, new.user_id, new.role)
      on conflict (business_id, user_id) do update set role = excluded.role;
    else
      delete from public.memberships m where m.business_id = new.business_id and m.user_id = new.user_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger staff_sync_membership
  after update or delete on public.staff
  for each row execute function public.staff_sync_membership();

-- ───────────────────────────── Row Level Security ─────────────────────────────

alter table public.businesses         enable row level security;
alter table public.memberships        enable row level security;
alter table public.profiles           enable row level security;
alter table public.staff              enable row level security;
alter table public.properties         enable row level security;
alter table public.guests             enable row level security;
alter table public.bookings           enable row level security;
alter table public.payments           enable row level security;
alter table public.expenses           enable row level security;
alter table public.income_entries     enable row level security;
alter table public.housekeeping_tasks enable row level security;
alter table public.maintenance_issues enable row level security;
alter table public.blocked_dates      enable row level security;
alter table public.invoices           enable row level security;

-- businesses: members read; owner/admin edit the profile columns. Rows are
-- created by create_business() and never deleted from the client.
create policy businesses_select on public.businesses for select to authenticated
  using (public.is_member(id));
create policy businesses_update on public.businesses for update to authenticated
  using (public.has_role(id, array['owner', 'admin']))
  with check (public.has_role(id, array['owner', 'admin']));

-- memberships: read your own, or all of them if you run the business.
-- Written only by the SECURITY DEFINER functions above.
create policy memberships_select on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or public.has_role(business_id, array['owner', 'admin']));

-- profiles: strictly your own.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- staff: managers need the directory to assign work; cleaners see only themselves.
create policy staff_select on public.staff for select to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']) or user_id = (select auth.uid()));
create policy staff_insert on public.staff for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'admin']));
create policy staff_update on public.staff for update to authenticated
  using (public.has_role(business_id, array['owner', 'admin']))
  with check (public.has_role(business_id, array['owner', 'admin']));
create policy staff_delete on public.staff for delete to authenticated
  using (public.has_role(business_id, array['owner', 'admin']));

-- properties: everyone in the business can see them; owner/admin manage them.
create policy properties_select on public.properties for select to authenticated
  using (public.is_member(business_id));
create policy properties_insert on public.properties for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'admin']));
create policy properties_update on public.properties for update to authenticated
  using (public.has_role(business_id, array['owner', 'admin']))
  with check (public.has_role(business_id, array['owner', 'admin']));
create policy properties_delete on public.properties for delete to authenticated
  using (public.has_role(business_id, array['owner', 'admin']));

-- guests, bookings, payments, expenses, other income, blocked dates:
-- owner / admin / manager. Cleaners have no access to personal or financial data.
create policy guests_all on public.guests for all to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']))
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));

create policy bookings_all on public.bookings for all to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']))
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));

create policy payments_all on public.payments for all to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']))
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));

create policy expenses_all on public.expenses for all to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']))
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));

create policy income_all on public.income_entries for all to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']))
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));

create policy blocked_all on public.blocked_dates for all to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']))
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));

-- housekeeping: managers run the board; a cleaner sees and updates only the
-- tasks assigned to them (tasks_guard stops them re-planning).
create policy tasks_select on public.housekeeping_tasks for select to authenticated
  using (
    public.has_role(business_id, array['owner', 'admin', 'manager'])
    or (public.has_role(business_id, array['cleaner']) and assignee_id = public.my_staff_id(business_id))
  );
create policy tasks_insert on public.housekeeping_tasks for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));
create policy tasks_update on public.housekeeping_tasks for update to authenticated
  using (
    public.has_role(business_id, array['owner', 'admin', 'manager'])
    or (public.has_role(business_id, array['cleaner']) and assignee_id = public.my_staff_id(business_id))
  )
  with check (
    public.has_role(business_id, array['owner', 'admin', 'manager'])
    or (public.has_role(business_id, array['cleaner']) and assignee_id = public.my_staff_id(business_id))
  );
create policy tasks_delete on public.housekeeping_tasks for delete to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']));

-- maintenance: anyone in the business can see and report; managers handle them.
create policy issues_select on public.maintenance_issues for select to authenticated
  using (public.is_member(business_id));
create policy issues_insert on public.maintenance_issues for insert to authenticated
  with check (
    public.has_role(business_id, array['owner', 'admin', 'manager'])
    or (public.has_role(business_id, array['cleaner'])
        and status = 'open' and actual_cost = 0 and expense_id is null)
  );
create policy issues_update on public.maintenance_issues for update to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']))
  with check (public.has_role(business_id, array['owner', 'admin', 'manager']));
create policy issues_delete on public.maintenance_issues for delete to authenticated
  using (public.has_role(business_id, array['owner', 'admin', 'manager']));

-- invoices: the owner reads them; only the billing backend writes them.
create policy invoices_select on public.invoices for select to authenticated
  using (public.has_role(business_id, array['owner']));

-- ───────────────────────────── Privileges ─────────────────────────────
-- Nothing for anonymous visitors. Signed-in users get table access that RLS
-- then narrows; a few columns and tables are withheld entirely.

revoke all on all tables in schema public from anon, authenticated;

-- Functions are executable by PUBLIC by default; close that for everything
-- defined above (extension-owned functions are left alone).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

grant usage on schema public to authenticated;

grant select on public.businesses to authenticated;
-- `plan`, `booking_seq` and `created_by` are deliberately not listed: a
-- subscription can only be changed by the billing backend.
grant update (name, registration_no, phone, email, address, city, state, notification_prefs)
  on public.businesses to authenticated;

grant select on public.memberships to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.invoices to authenticated;

grant select, insert, update, delete on
  public.staff, public.properties, public.guests, public.bookings, public.payments,
  public.expenses, public.income_entries, public.housekeeping_tasks,
  public.maintenance_issues, public.blocked_dates
to authenticated;

grant execute on function
  public.current_role_in(uuid), public.has_role(uuid, text[]), public.is_member(uuid),
  public.my_staff_id(uuid), public.is_end_user(),
  public.create_business(text), public.accept_staff_invite()
to authenticated;

-- ───────────────────────────── Storage ─────────────────────────────
-- Photos live in the `media` bucket under {business_id}/{folder}/{uuid}.ext.
-- Files are readable through their unguessable URL (so <img> tags work
-- without signing); only members of the business can add or remove files in
-- their own folder. Do not store identity documents in this bucket.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/gif'])
on conflict (id) do nothing;

create function public.is_member_of_folder(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid())
      and m.business_id::text = split_part(object_name, '/', 1)
  )
$$;
revoke all on function public.is_member_of_folder(text) from public, anon;
grant execute on function public.is_member_of_folder(text) to authenticated;

create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_member_of_folder(name));
create policy media_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_member_of_folder(name))
  with check (bucket_id = 'media' and public.is_member_of_folder(name));
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_member_of_folder(name));
