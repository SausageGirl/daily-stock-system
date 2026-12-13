-- LG Daily Stock. Apply this file on the Supabase project (SQL editor or `supabase db push`).
--
-- Hosted auth settings (dashboard, not SQL):
--   * Email confirmations off
--   * Public sign-ups off
--   * OAuth providers off
-- The app signs in with a username. Supabase Auth still stores
-- {username}@users.dailystock.local. Nothing in the UI shows that address.
-- The trigger below always creates a staff profile. Admin is granted afterwards
-- by scripts/create-admin.mjs or the admin account API, which use the service role.
--
-- Quantity: null means not entered. Zero is a real count.
-- Daily lines copy part_no, part_name, and section_label. Later master edits do not
-- rewrite saved lines. Saving one date does not change any other date.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Masters
-- ---------------------------------------------------------------------------

create table public.suppliers (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null,
  sort_order integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint suppliers_name_not_blank check (char_length(btrim(name)) > 0)
);

create unique index suppliers_name_unique on public.suppliers (lower(btrim(name)));

create table public.parts (
  id uuid primary key default extensions.gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  part_no text not null,
  part_name text not null,
  section_label text,
  sort_order integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint parts_part_no_not_blank check (char_length(btrim(part_no)) > 0),
  constraint parts_part_name_not_blank check (char_length(btrim(part_name)) > 0)
);

comment on column public.parts.part_no is
  'Not unique inside a supplier. Ducksung repeats numbers across section groups.';
comment on column public.parts.section_label is
  'Group heading in the stock table. Not a data column.';

create index parts_supplier_idx on public.parts (supplier_id, sort_order);

create table public.inspectors (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null,
  sort_order integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inspectors_name_not_blank check (char_length(btrim(name)) > 0)
);

create unique index inspectors_name_unique on public.inspectors (lower(btrim(name)));

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  role text not null default 'staff',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9][a-z0-9._-]{1,31}$'),
  constraint profiles_role_check check (role in ('admin', 'staff'))
);

comment on table public.profiles is
  'Login accounts. Username is what people type. The auth email is never shown.';

-- ---------------------------------------------------------------------------
-- Daily stock. One entry per supplier per Bangkok business date.
-- ---------------------------------------------------------------------------

create table public.stock_entries (
  id uuid primary key default extensions.gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  stock_date date not null,
  inspector_name text,
  count_time text,
  remark text,
  saved_at timestamptz not null default now(),
  saved_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint stock_entries_supplier_date unique (supplier_id, stock_date),
  constraint stock_entries_count_time check (
    count_time is null or count_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  constraint stock_entries_remark_length check (remark is null or char_length(remark) <= 2000),
  constraint stock_entries_inspector_length check (
    inspector_name is null or char_length(inspector_name) <= 80
  )
);

create index stock_entries_saved_by_idx
  on public.stock_entries (saved_by, saved_at desc);

create table public.stock_lines (
  id uuid primary key default extensions.gen_random_uuid(),
  entry_id uuid not null references public.stock_entries (id) on delete cascade,
  part_id uuid references public.parts (id) on delete set null,
  part_no text not null,
  part_name text not null,
  section_label text,
  sort_order integer not null,
  qty integer,
  constraint stock_lines_qty_nonnegative check (qty is null or qty >= 0),
  constraint stock_lines_part_no_not_blank check (char_length(btrim(part_no)) > 0),
  constraint stock_lines_part_name_not_blank check (char_length(btrim(part_name)) > 0)
);

comment on column public.stock_lines.qty is
  'Null means not entered. Zero is a real count.';
comment on column public.stock_lines.part_name is
  'Snapshot copied at save time. Renaming the master part does not change this.';

create index stock_lines_entry_idx on public.stock_lines (entry_id);

create table public.stock_revisions (
  id uuid primary key default extensions.gen_random_uuid(),
  entry_id uuid not null references public.stock_entries (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  saved_at timestamptz not null,
  inspector_name text,
  count_time text,
  remark text
);

create index stock_revisions_entry_idx
  on public.stock_revisions (entry_id, saved_at desc);

create table public.stock_revision_lines (
  id uuid primary key default extensions.gen_random_uuid(),
  revision_id uuid not null references public.stock_revisions (id) on delete cascade,
  part_id uuid references public.parts (id) on delete set null,
  part_no text not null,
  part_name text not null,
  section_label text,
  sort_order integer not null,
  qty integer,
  constraint stock_revision_lines_qty_nonnegative check (qty is null or qty >= 0)
);

create index stock_revision_lines_revision_idx
  on public.stock_revision_lines (revision_id);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  new.updated_at = now();
  return new;
end;
$fn$;

create trigger suppliers_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

create trigger parts_updated_at
  before update on public.parts
  for each row execute function public.set_updated_at();

create trigger inspectors_updated_at
  before update on public.inspectors
  for each row execute function public.set_updated_at();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.protect_profile()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  if new.id is distinct from old.id then
    raise exception 'profile id cannot change';
  end if;
  if new.username is distinct from old.username then
    raise exception 'username cannot change';
  end if;
  if new.role not in ('admin', 'staff') then
    raise exception 'invalid role';
  end if;
  return new;
end;
$fn$;

create trigger profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile();

-- Always staff. A public sign-up cannot mint an admin if sign-ups are left on.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_username text;
begin
  v_username := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if v_username = '' then
    v_username := lower(split_part(coalesce(new.email, ''), '@', 1));
  end if;
  if v_username !~ '^[a-z0-9][a-z0-9._-]{1,31}$' then
    raise exception 'invalid username';
  end if;
  insert into public.profiles (id, username, role, is_active)
  values (new.id, v_username, 'staff', true);
  return new;
end;
$fn$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Access helpers. Security definer so policy checks do not recurse through RLS.
-- ---------------------------------------------------------------------------

create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active
  );
$fn$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active
      and role = 'admin'
  );
$fn$;

-- ---------------------------------------------------------------------------
-- Save one supplier for one date.
-- Replaces that date's lines, leaves every other date alone, and appends a revision.
-- If updated_at changed since the screen loaded, returns conflict and writes nothing.
-- ---------------------------------------------------------------------------

create or replace function public.save_stock(
  p_supplier_id uuid,
  p_stock_date date,
  p_expected_updated_at timestamptz,
  p_inspector_name text,
  p_count_time text,
  p_remark text,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_entry public.stock_entries;
  v_now timestamptz := clock_timestamp();
  v_inspector text := nullif(btrim(coalesce(p_inspector_name, '')), '');
  v_time text := nullif(btrim(coalesce(p_count_time, '')), '');
  v_remark text := nullif(btrim(coalesce(p_remark, '')), '');
  v_revision_id uuid;
  v_item record;
  v_part_id uuid;
  v_part_no text;
  v_part_name text;
begin
  if not public.is_active_member() then
    raise exception 'not authorized';
  end if;

  if p_supplier_id is null or p_stock_date is null then
    raise exception 'supplier and date are required';
  end if;

  if not exists (select 1 from public.suppliers where id = p_supplier_id) then
    raise exception 'supplier and date are required';
  end if;

  if v_inspector is not null and char_length(v_inspector) > 80 then
    raise exception 'inspector name is too long';
  end if;

  if v_time is not null and v_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'update time must be HH:MM';
  end if;

  if v_remark is not null and char_length(v_remark) > 2000 then
    raise exception 'remark is too long';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'lines must be an array';
  end if;

  if jsonb_array_length(p_lines) > 500 then
    raise exception 'too many lines';
  end if;

  for v_item in
    select value from jsonb_array_elements(p_lines)
  loop
    v_part_no := btrim(coalesce(v_item.value ->> 'part_no', ''));
    v_part_name := btrim(coalesce(v_item.value ->> 'part_name', ''));
    if v_part_no = '' or v_part_name = '' then
      raise exception 'part number and name are required';
    end if;

    if v_item.value ? 'qty' and jsonb_typeof(v_item.value -> 'qty') <> 'null' then
      if coalesce(v_item.value ->> 'qty', '') !~ '^\d+$' then
        raise exception 'quantity must be a whole number or empty';
      end if;
      if (v_item.value ->> 'qty')::numeric > 1000000000 then
        raise exception 'quantity is too large';
      end if;
    end if;

    if coalesce(v_item.value ->> 'part_id', '') <> ''
       and (v_item.value ->> 'part_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      raise exception 'part does not belong to this supplier';
    end if;

    v_part_id := nullif(v_item.value ->> 'part_id', '')::uuid;
    if v_part_id is not null and not exists (
      select 1
      from public.parts
      where id = v_part_id
        and supplier_id = p_supplier_id
    ) then
      raise exception 'part does not belong to this supplier';
    end if;
  end loop;

  perform pg_advisory_xact_lock(
    hashtextextended(p_supplier_id::text || ':' || p_stock_date::text, 0)
  );

  select *
  into v_entry
  from public.stock_entries
  where supplier_id = p_supplier_id
    and stock_date = p_stock_date
  for update;

  if found then
    if p_expected_updated_at is null
       or date_trunc('milliseconds', v_entry.updated_at)
          is distinct from date_trunc('milliseconds', p_expected_updated_at)
    then
      return jsonb_build_object(
        'conflict', true,
        'updated_at', v_entry.updated_at
      );
    end if;

    update public.stock_entries
    set inspector_name = v_inspector,
        count_time = v_time,
        remark = v_remark,
        saved_at = v_now,
        saved_by = auth.uid(),
        updated_at = v_now
    where id = v_entry.id;

    delete from public.stock_lines where entry_id = v_entry.id;
  else
    if p_expected_updated_at is not null then
      return jsonb_build_object('conflict', true);
    end if;

    insert into public.stock_entries (
      supplier_id,
      stock_date,
      inspector_name,
      count_time,
      remark,
      saved_at,
      saved_by,
      updated_at
    )
    values (
      p_supplier_id,
      p_stock_date,
      v_inspector,
      v_time,
      v_remark,
      v_now,
      auth.uid(),
      v_now
    )
    returning * into v_entry;
  end if;

  insert into public.stock_lines (
    entry_id,
    part_id,
    part_no,
    part_name,
    section_label,
    sort_order,
    qty
  )
  select
    v_entry.id,
    nullif(item ->> 'part_id', '')::uuid,
    btrim(item ->> 'part_no'),
    btrim(item ->> 'part_name'),
    nullif(btrim(coalesce(item ->> 'section_label', '')), ''),
    coalesce((item ->> 'sort_order')::integer, 0),
    case
      when not (item ? 'qty') or jsonb_typeof(item -> 'qty') = 'null' then null
      else (item ->> 'qty')::integer
    end
  from jsonb_array_elements(p_lines) as item;

  insert into public.stock_revisions (
    entry_id,
    actor_id,
    saved_at,
    inspector_name,
    count_time,
    remark
  )
  values (
    v_entry.id,
    auth.uid(),
    v_now,
    v_inspector,
    v_time,
    v_remark
  )
  returning id into v_revision_id;

  insert into public.stock_revision_lines (
    revision_id,
    part_id,
    part_no,
    part_name,
    section_label,
    sort_order,
    qty
  )
  select
    v_revision_id,
    part_id,
    part_no,
    part_name,
    section_label,
    sort_order,
    qty
  from public.stock_lines
  where entry_id = v_entry.id;

  return jsonb_build_object(
    'conflict', false,
    'entry_id', v_entry.id,
    'updated_at', v_now,
    'saved_at', v_now
  );
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Privileges. Anonymous has no table access. Stock writes go through save_stock
-- so every save keeps a revision. Direct deletes are not granted.
-- ---------------------------------------------------------------------------

revoke all on table public.suppliers from anon, authenticated;
revoke all on table public.parts from anon, authenticated;
revoke all on table public.inspectors from anon, authenticated;
revoke all on table public.profiles from anon, authenticated;
revoke all on table public.stock_entries from anon, authenticated;
revoke all on table public.stock_lines from anon, authenticated;
revoke all on table public.stock_revisions from anon, authenticated;
revoke all on table public.stock_revision_lines from anon, authenticated;

grant select, insert, update on table public.suppliers to authenticated;
grant select, insert, update on table public.parts to authenticated;
grant select, insert, update on table public.inspectors to authenticated;
grant select, update on table public.profiles to authenticated;
grant select on table public.stock_entries to authenticated;
grant select on table public.stock_lines to authenticated;
grant select on table public.stock_revisions to authenticated;
grant select on table public.stock_revision_lines to authenticated;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.protect_profile() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.is_active_member() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.save_stock(uuid, date, timestamptz, text, text, text, jsonb) from public, anon;

grant execute on function public.is_active_member() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.save_stock(uuid, date, timestamptz, text, text, text, jsonb) to authenticated;

alter table public.suppliers enable row level security;
alter table public.parts enable row level security;
alter table public.inspectors enable row level security;
alter table public.profiles enable row level security;
alter table public.stock_entries enable row level security;
alter table public.stock_lines enable row level security;
alter table public.stock_revisions enable row level security;
alter table public.stock_revision_lines enable row level security;

create policy suppliers_select on public.suppliers
  for select to authenticated
  using (public.is_active_member());

create policy suppliers_insert on public.suppliers
  for insert to authenticated
  with check (public.is_active_member());

create policy suppliers_update on public.suppliers
  for update to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

create policy parts_select on public.parts
  for select to authenticated
  using (public.is_active_member());

create policy parts_insert on public.parts
  for insert to authenticated
  with check (public.is_active_member());

create policy parts_update on public.parts
  for update to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

create policy inspectors_select on public.inspectors
  for select to authenticated
  using (public.is_active_member());

create policy inspectors_insert on public.inspectors
  for insert to authenticated
  with check (public.is_active_member());

create policy inspectors_update on public.inspectors
  for update to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

create policy profiles_select on public.profiles
  for select to authenticated
  using (public.is_active_member());

create policy profiles_update on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy stock_entries_select on public.stock_entries
  for select to authenticated
  using (public.is_active_member());

create policy stock_lines_select on public.stock_lines
  for select to authenticated
  using (public.is_active_member());

create policy stock_revisions_select on public.stock_revisions
  for select to authenticated
  using (public.is_active_member());

create policy stock_revision_lines_select on public.stock_revision_lines
  for select to authenticated
  using (public.is_active_member());

-- ---------------------------------------------------------------------------
-- Seed. Spelling follows the source list, including "Heater Assemby".
-- ---------------------------------------------------------------------------

insert into public.suppliers (name, sort_order)
values
  ('ShinSung', 10),
  ('Paracom', 20),
  ('Dae-A', 30),
  ('HSETH', 40),
  ('SHC', 50),
  ('Ducksung', 60);

insert into public.inspectors (name, sort_order)
values
  ('Tanachot', 10),
  ('Atthaphon', 20),
  ('Jhirasak', 30),
  ('Wirawut', 40),
  ('Udomsak', 50),
  ('Pakpoom', 60),
  ('Phuthiset', 70),
  ('Wanlapa', 80),
  ('Prasit', 90),
  ('Chingchai', 100);

do $seed$
declare
  shin uuid;
  para uuid;
  daea uuid;
  hseth uuid;
  shc uuid;
  duck uuid;
begin
  select id into shin from public.suppliers where name = 'ShinSung';
  select id into para from public.suppliers where name = 'Paracom';
  select id into daea from public.suppliers where name = 'Dae-A';
  select id into hseth from public.suppliers where name = 'HSETH';
  select id into shc from public.suppliers where name = 'SHC';
  select id into duck from public.suppliers where name = 'Ducksung';

  insert into public.parts (supplier_id, part_no, part_name, section_label, sort_order)
  values
    (shin, '3650EY3002A', 'Handle ขาว', null, 10),
    (shin, '3650EY3002G', 'Handle เทา', null, 20),
    (shin, '4778EY3002A', 'Stopper W2.', null, 30),
    (shin, 'MEG64858802', 'Holder ยาว', null, 40),
    (shin, '4930EA3002F', 'Holder สั้น', null, 50),
    (shin, 'MFZ66032503', 'Packing สีขาว', null, 60),
    (shin, 'MFZ66032504', 'Packing สีเทา', null, 70),
    (shin, 'AJQ75298110', 'Tub Drum TD', null, 80),
    (shin, 'AJQ75298114', 'Tub Drum TB', null, 90),
    (para, 'AEG73150308', 'Heater Assemby', null, 10),
    (daea, 'EAD64205502', 'Harness Single', null, 10),
    (hseth, 'EAD64205502', 'Harness Single', null, 10),
    (shc, 'MEA66391501', 'Guide Cover สีขาว', null, 10),
    (shc, 'MEA66391502', 'Guide Cover สีดำ', null, 20),
    (shc, '4810EL1007B', 'Bracket Heater D1', null, 30),
    (duck, '3660EA3006B', 'Housing,Gear(Lower)', '131', 10),
    (duck, '4470FA3991D', 'Housing,Gear(Upper)', '131', 20),
    (duck, '4370EA3008E', 'Shaft,Washing', '131', 30),
    (duck, '4370EA3011S', 'Shaft,Gear', '131', 40),
    (duck, '4370EA3012D', 'Shaft,Spin', '131', 50),
    (duck, '3660EA3006J', 'Housing,Gear(Lower)', '7F7', 60),
    (duck, '4470FA3991Q', 'Housing,Gear(Upper)', '7F7', 70),
    (duck, '4370EA3012R', 'Shaft,Spin', '7F7', 80),
    (duck, '4370EA3011S', 'Shaft,Gear', '7F7', 90),
    (duck, '4370EA3008V', 'Shaft,Washing', '7F7', 100),
    (duck, 'AEN74531805', 'Housing Assembly,Gear(Upper)', '25, 27', 110),
    (duck, 'MEK64006702', 'Housing,Gear(Lower)', '25, 27', 120),
    (duck, 'MHJ64496005', 'Shaft,Gear', '25, 27', 130),
    (duck, '4370EA3008S', 'Shaft,Washing', '25, 27', 140),
    (duck, 'AEN74531806', 'Housing Assembly,Gear(Upper)', 'AGT', 150),
    (duck, 'MHJ65836701', 'Shaft,Washing', 'AGT', 160),
    (duck, 'MEK64006702', 'Housing,Gear(Lower)', 'AGT', 170),
    (duck, 'MHJ64496005', 'Shaft,Gear', 'AGT', 180),
    (duck, 'AEN74532308', 'Housing Assembly,Gear', '27', 190),
    (duck, 'AEN74532318', 'Housing Assembly,Gear', 'AGT', 200),
    (duck, 'AHR73289802', 'Shaft Assembly SVC', 'SVC', 210);
end;
$seed$;
