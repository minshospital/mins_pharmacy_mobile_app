-- send_proforma: the only way a proforma is sent to a customer.
-- Prices, GST rates and stock come from the pharmacy cache, never from the caller, and the
-- proforma, its lines and the under_review -> proforma_sent transition commit together.
-- Totals use the same rules as calculateProforma in packages/shared/src/proforma.ts:
-- out-of-stock lines are listed but not charged, and GST is extracted from the MRP.

create function public.send_proforma(p_order_id uuid, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_proforma_id uuid;
  v_version integer;
  v_line jsonb;
  v_medicine public.medicines_cache;
  v_quantity integer;
  v_substitute_for text;
  v_available integer;
  v_in_stock boolean;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_gst bigint := 0;
  v_delivery_fee bigint;
  v_current_month text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM');
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select private.user_role()) is distinct from 'pharmacist' then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;

  if jsonb_typeof(p_lines) is distinct from 'array'
     or jsonb_array_length(p_lines) not between 1 and 50 then
    raise exception 'invalid_lines' using errcode = 'P0001';
  end if;
  -- One line per medicine, so stock is never counted twice for the same item.
  if (select count(distinct l ->> 'medicine_id') from jsonb_array_elements(p_lines) l)
     <> jsonb_array_length(p_lines) then
    raise exception 'duplicate_medicine' using errcode = 'P0001';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if v_order.status <> 'under_review' then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;

  select coalesce(max(version), 0) + 1 into v_version
  from public.proformas where order_id = p_order_id;

  select coalesce((select (value #>> '{}')::bigint from public.settings
                   where key = 'delivery_fee_paise'), 0)
  into v_delivery_fee;

  -- Totals are filled in after the lines are priced.
  insert into public.proformas (order_id, version, subtotal_paise, gst_included_paise,
    delivery_fee_paise, total_paise, created_by)
  values (p_order_id, v_version, 0, 0, v_delivery_fee, v_delivery_fee, (select auth.uid()))
  returning id into v_proforma_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line -> 'quantity') is distinct from 'number'
       or jsonb_typeof(v_line -> 'medicine_id') is distinct from 'string' then
      raise exception 'invalid_lines' using errcode = 'P0001';
    end if;
    v_quantity := (v_line ->> 'quantity')::integer;
    if v_quantity not between 1 and 999 then
      raise exception 'invalid_lines' using errcode = 'P0001';
    end if;
    v_substitute_for := nullif(btrim(left(v_line ->> 'substitute_for', 200)), '');

    select * into v_medicine from public.medicines_cache where id = v_line ->> 'medicine_id';
    if not found then
      raise exception 'medicine_not_found' using errcode = 'P0002';
    end if;
    if v_medicine.schedule = 'X' then
      raise exception 'schedule_x_blocked' using errcode = 'P0001';
    end if;

    select coalesce(sum(quantity), 0) into v_available
    from public.stock_cache
    where medicine_id = v_medicine.id and expiry >= v_current_month;
    v_in_stock := v_available >= v_quantity;

    if v_in_stock then
      v_line_total := v_quantity * v_medicine.mrp_paise;
      v_subtotal := v_subtotal + v_line_total;
      v_gst := v_gst + round(
        v_line_total * v_medicine.gst_rate_percent / (100 + v_medicine.gst_rate_percent)
      )::bigint;
    end if;

    insert into public.proforma_lines (proforma_id, medicine_id, name, quantity, unit_price_paise,
      gst_rate_percent, in_stock, substitute_for)
    values (v_proforma_id, v_medicine.id, v_medicine.name, v_quantity, v_medicine.mrp_paise,
      v_medicine.gst_rate_percent, v_in_stock, v_substitute_for);
  end loop;

  if v_subtotal = 0 then
    raise exception 'no_items_in_stock' using errcode = 'P0001';
  end if;

  update public.proformas
  set subtotal_paise = v_subtotal,
      gst_included_paise = v_gst,
      total_paise = v_subtotal + v_delivery_fee
  where id = v_proforma_id;

  perform public.transition_order(p_order_id, 'proforma_sent');

  return v_proforma_id;
end;
$$;

revoke execute on function public.send_proforma(uuid, jsonb) from public, anon;
grant execute on function public.send_proforma(uuid, jsonb) to authenticated;
