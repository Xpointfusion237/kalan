create or replace function private.platform_create_school_impl(p_name text, p_city text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_school_id uuid;
  v_name text := pg_catalog.btrim(p_name);
  v_city text := pg_catalog.btrim(p_city);
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if not exists (
    select 1 from private.platform_owners po where po.user_id = v_user_id
  ) then
    raise exception 'PLATFORM_OWNER_REQUIRED' using errcode = '42501';
  end if;

  if v_name is null or v_name = '' or pg_catalog.length(v_name) > 160 then
    raise exception 'INVALID_SCHOOL_NAME' using errcode = '22023';
  end if;

  if v_city is null or v_city = '' or pg_catalog.length(v_city) > 120 then
    raise exception 'INVALID_SCHOOL_CITY' using errcode = '22023';
  end if;

  insert into public.profiles (id, full_name)
  select u.id, coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1))
  from auth.users u
  where u.id = v_user_id
  on conflict (id) do nothing;

  insert into public.schools (name, address, country_code, currency_code, timezone, default_language)
  values (v_name, v_city || ', Côte d’Ivoire', 'CI', 'XOF', 'Africa/Abidjan', 'fr')
  returning id into v_school_id;

  insert into public.school_memberships (school_id, user_id, role, is_active)
  values (v_school_id, v_user_id, 'owner', true);

  return v_school_id;
end;
$$;

revoke all on function private.platform_create_school_impl(text, text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.platform_create_school_impl(text, text) to authenticated;

create or replace function public.platform_create_school(p_name text, p_city text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.platform_create_school_impl(p_name, p_city);
$$;

revoke all on function public.platform_create_school(text, text) from public, anon;
grant execute on function public.platform_create_school(text, text) to authenticated;
