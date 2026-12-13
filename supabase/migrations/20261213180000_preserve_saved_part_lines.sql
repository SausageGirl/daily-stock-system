-- Keep snapshotted part text on a saved day, and do not add a deleted part
-- onto a date that has no line for it.
-- Apply on the existing Supabase project (SQL editor or `supabase db push`).

-- ---------------------------------------------------------------------------
-- Save one supplier for one date.
-- Updates quantities on lines this date already has. Part number, name, and
-- section on those rows stay as snapshotted. An inactive part is not added
-- when this date has no line for it. Other dates are untouched.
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
  v_section text;
  v_sort integer;
  v_qty integer;
  v_line_id uuid;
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

  for v_item in
    select value from jsonb_array_elements(p_lines)
  loop
    v_part_id := nullif(v_item.value ->> 'part_id', '')::uuid;
    v_part_no := btrim(coalesce(v_item.value ->> 'part_no', ''));
    v_part_name := btrim(coalesce(v_item.value ->> 'part_name', ''));
    v_section := nullif(btrim(coalesce(v_item.value ->> 'section_label', '')), '');
    v_sort := coalesce((v_item.value ->> 'sort_order')::integer, 0);
    if v_item.value ? 'qty' and jsonb_typeof(v_item.value -> 'qty') <> 'null' then
      v_qty := (v_item.value ->> 'qty')::integer;
    else
      v_qty := null;
    end if;

    v_line_id := null;
    if v_part_id is not null then
      select id
      into v_line_id
      from public.stock_lines
      where entry_id = v_entry.id
        and part_id = v_part_id
      limit 1;
    else
      select id
      into v_line_id
      from public.stock_lines
      where entry_id = v_entry.id
        and part_id is null
        and part_no = v_part_no
        and part_name = v_part_name
        and section_label is not distinct from v_section
        and sort_order = v_sort
      limit 1;
    end if;

    if v_line_id is not null then
      -- Quantity only. The snapshotted part number, name, and section stay.
      update public.stock_lines
      set qty = v_qty
      where id = v_line_id;
    elsif v_part_id is null or exists (
      select 1
      from public.parts
      where id = v_part_id
        and supplier_id = p_supplier_id
        and is_active
    ) then
      insert into public.stock_lines (
        entry_id,
        part_id,
        part_no,
        part_name,
        section_label,
        sort_order,
        qty
      )
      values (
        v_entry.id,
        v_part_id,
        v_part_no,
        v_part_name,
        v_section,
        v_sort,
        v_qty
      );
    end if;
  end loop;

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
