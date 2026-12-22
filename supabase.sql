-- Rancho · base de datos (v1.0.0)
-- Va en el mismo proyecto de Supabase que Avanzada, con tablas propias (rancho_*).
-- Usa la misma cuenta de usuario, pero el acceso a Rancho es independiente:
-- dar acceso a Rancho NO da acceso a Avanzada, y al revés.
-- Los administradores de Avanzada (profiles.role = 'admin') son también administradores de Rancho.
-- Pegar entero en Supabase → SQL Editor → New query → Run. Se puede ejecutar más de una vez.

-- ---------------------------------------------------------------- acceso
create table if not exists public.rancho_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  approved boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.rancho_access enable row level security;

create or replace function public.rancho_ok() returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.rancho_access where user_id = auth.uid() and approved);
$$;

drop policy if exists "rancho ver mi acceso" on public.rancho_access;
create policy "rancho ver mi acceso" on public.rancho_access
  for select using (user_id = auth.uid() or public.is_admin());

-- Quién soy en Rancho (lo pide la app al entrar)
create or replace function public.rancho_me() returns jsonb
language sql security definer stable set search_path = public as $$
  select jsonb_build_object(
    'ok', public.rancho_ok(),
    'admin', public.is_admin(),
    'name', coalesce((select name from public.profiles where id = auth.uid()), ''),
    'email', (select email from auth.users where id = auth.uid()));
$$;

-- Lista de usuarios de Rancho (solo administradores)
create or replace function public.rancho_admin_users()
returns table (id uuid, email text, name text, approved boolean, admin boolean, last_seen timestamptz, created_at timestamptz)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  return query
    select u.id, u.email::text, coalesce(p.name, ''), coalesce(a.approved, false) or coalesce(p.role = 'admin' and p.approved, false),
      coalesce(p.role = 'admin' and p.approved, false), p.last_seen, coalesce(a.created_at, u.created_at)
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.rancho_access a on a.user_id = u.id
    where a.user_id is not null or (p.role = 'admin' and p.approved)
    order by 7 desc;
end; $$;

-- Crear usuario para Rancho. Si el correo ya existe (por ejemplo, de Avanzada), solo le da acceso a Rancho.
create or replace function public.rancho_admin_create_user(p_email text, p_password text, p_name text default '')
returns uuid language plpgsql security definer set search_path = public, extensions, auth as $$
declare uid uuid; v_email text := lower(trim(p_email));
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  select id into uid from auth.users where lower(email) = v_email;
  if uid is null then
    if length(coalesce(p_password, '')) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres'; end if;
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', v_email,
      extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', p_name), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text,
      jsonb_build_object('sub', uid::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
    -- El perfil lo crea el disparador de Avanzada sin acceso a Avanzada; solo ponemos el nombre.
    update public.profiles set name = p_name where id = uid;
  end if;
  insert into public.rancho_access (user_id, approved) values (uid, true)
  on conflict (user_id) do update set approved = true;
  return uid;
end; $$;

create or replace function public.rancho_admin_set(uid uuid, p_approved boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  if uid = auth.uid() then raise exception 'No puedes quitarte el acceso a ti mismo'; end if;
  insert into public.rancho_access (user_id, approved) values (uid, p_approved)
  on conflict (user_id) do update set approved = p_approved;
end; $$;

-- Quitar de Rancho (no borra la cuenta, por si la usa en Avanzada)
create or replace function public.rancho_admin_remove(uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  if uid = auth.uid() then raise exception 'No puedes quitarte a ti mismo'; end if;
  delete from public.rancho_access where user_id = uid;
  delete from public.rancho_hh_members where user_id = uid;
end; $$;

-- ---------------------------------------------------------------- solicitudes de acceso
create table if not exists public.rancho_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists rancho_requests_email on public.rancho_requests (lower(email));
alter table public.rancho_requests enable row level security;
drop policy if exists "rancho admin ve solicitudes" on public.rancho_requests;
create policy "rancho admin ve solicitudes" on public.rancho_requests for select using (public.is_admin());
drop policy if exists "rancho admin borra solicitudes" on public.rancho_requests;
create policy "rancho admin borra solicitudes" on public.rancho_requests for delete using (public.is_admin());
revoke all on public.rancho_requests from anon, authenticated;
grant select, delete on public.rancho_requests to authenticated;

create or replace function public.rancho_request_access(p_name text, p_email text, p_message text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); v_name text := trim(coalesce(p_name, ''));
begin
  if length(v_name) < 2 or length(v_name) > 80 then raise exception 'Escribe tu nombre'; end if;
  if length(v_email) > 120 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Escribe un correo válido'; end if;
  if (select count(*) from public.rancho_requests where created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.rancho_requests) >= 300 then
    raise exception 'Hay muchas solicitudes ahora mismo. Inténtalo más tarde';
  end if;
  insert into public.rancho_requests (name, email, message)
  values (v_name, v_email, left(trim(coalesce(p_message, '')), 600))
  on conflict do nothing;
end; $$;
revoke execute on function public.rancho_request_access(text, text, text) from public;
grant execute on function public.rancho_request_access(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------- hogares (grupos que comparten menú)
create table if not exists public.rancho_households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Mi casa',
  code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  settings jsonb not null default '{}',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.rancho_hh_members (
  household_id uuid not null references public.rancho_households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
alter table public.rancho_households enable row level security;
alter table public.rancho_hh_members enable row level security;

create or replace function public.rancho_in(h uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select public.rancho_ok() and exists (select 1 from public.rancho_hh_members where household_id = h and user_id = auth.uid());
$$;

drop policy if exists "rancho ver mis hogares" on public.rancho_households;
create policy "rancho ver mis hogares" on public.rancho_households for select using (public.rancho_in(id));
drop policy if exists "rancho editar mis hogares" on public.rancho_households;
create policy "rancho editar mis hogares" on public.rancho_households for update using (public.rancho_in(id)) with check (public.rancho_in(id));
drop policy if exists "rancho ver miembros" on public.rancho_hh_members;
create policy "rancho ver miembros" on public.rancho_hh_members for select using (public.rancho_in(household_id));

create or replace function public.rancho_my_name() returns text
language sql security definer stable set search_path = public as $$
  select coalesce(nullif((select name from public.profiles where id = auth.uid()), ''),
    split_part((select email from auth.users where id = auth.uid()), '@', 1));
$$;

create or replace function public.rancho_create_household(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if not public.rancho_ok() then raise exception 'Sin acceso a Rancho'; end if;
  insert into public.rancho_households (name, created_by) values (left(coalesce(nullif(trim(p_name), ''), 'Mi casa'), 60), auth.uid()) returning id into h;
  insert into public.rancho_hh_members (household_id, user_id, name) values (h, auth.uid(), public.rancho_my_name());
  return h;
end; $$;

create or replace function public.rancho_join(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if not public.rancho_ok() then raise exception 'Sin acceso a Rancho'; end if;
  select id into h from public.rancho_households where code = upper(trim(p_code));
  if h is null then raise exception 'No existe ningún hogar con ese código'; end if;
  insert into public.rancho_hh_members (household_id, user_id, name) values (h, auth.uid(), public.rancho_my_name())
  on conflict do nothing;
  return h;
end; $$;

create or replace function public.rancho_leave(h uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.rancho_hh_members where household_id = h and user_id = auth.uid();
  -- si se queda vacío, se borra con todo lo suyo
  delete from public.rancho_households where id = h and not exists (select 1 from public.rancho_hh_members where household_id = h);
end; $$;

create or replace function public.rancho_new_code(h uuid)
returns text language plpgsql security definer set search_path = public as $$
declare c text := upper(substr(md5(random()::text), 1, 6));
begin
  if not public.rancho_in(h) then raise exception 'No perteneces a ese hogar'; end if;
  update public.rancho_households set code = c where id = h;
  return c;
end; $$;

-- ---------------------------------------------------------------- datos del hogar
create or replace function public.rancho_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end; $$;

-- Menús generados (el contenido va en data)
create table if not exists public.rancho_menus (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.rancho_households(id) on delete cascade,
  title text not null default '',
  data jsonb not null default '{}',
  archived boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rancho_menus_hh on public.rancho_menus (household_id, created_at desc);

-- Lista de la compra y despensa (kind = 'shop' | 'pantry')
create table if not exists public.rancho_items (
  household_id uuid not null references public.rancho_households(id) on delete cascade,
  id text not null,
  kind text not null default 'shop' check (kind in ('shop', 'pantry')),
  name text not null default '',
  qty text not null default '',
  section text not null default 'Otros',
  done boolean not null default false,
  deleted boolean not null default false,
  source text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now(),
  primary key (household_id, id)
);
create index if not exists rancho_items_hh on public.rancho_items (household_id, updated_at);

-- Recetas guardadas (favoritas e historial)
create table if not exists public.rancho_recipes (
  household_id uuid not null references public.rancho_households(id) on delete cascade,
  id text not null,
  data jsonb not null default '{}',
  fav boolean not null default false,
  cooked int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (household_id, id)
);

-- Propuestas para cambiar un plato (colaborativo)
create table if not exists public.rancho_proposals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.rancho_households(id) on delete cascade,
  menu_id uuid references public.rancho_menus(id) on delete cascade,
  slot text not null,
  old_name text not null default '',
  recipe jsonb not null default '{}',
  note text not null default '',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_by_name text not null default '',
  votes jsonb not null default '{}',
  status text not null default 'open' check (status in ('open', 'applied', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rancho_proposals_hh on public.rancho_proposals (household_id, updated_at);

do $$
declare t text;
begin
  foreach t in array array['rancho_households', 'rancho_menus', 'rancho_items', 'rancho_recipes', 'rancho_proposals'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.rancho_touch()', t || '_touch', t);
  end loop;
  foreach t in array array['rancho_menus', 'rancho_items', 'rancho_recipes', 'rancho_proposals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "rancho solo mi hogar" on public.%I', t);
    execute format('create policy "rancho solo mi hogar" on public.%I for all using (public.rancho_in(household_id)) with check (public.rancho_in(household_id))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- uso de la IA (lo cuenta la función rancho-ai)
create table if not exists public.rancho_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.rancho_ai_usage enable row level security;
drop policy if exists "rancho ver mi uso" on public.rancho_ai_usage;
create policy "rancho ver mi uso" on public.rancho_ai_usage for select using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------- permisos para la API
grant usage on schema public to anon, authenticated;
grant select on public.rancho_access, public.rancho_ai_usage to authenticated;
grant select, update on public.rancho_households to authenticated;
grant select on public.rancho_hh_members to authenticated;
grant select, insert, update, delete on public.rancho_menus, public.rancho_items, public.rancho_recipes, public.rancho_proposals to authenticated;
revoke execute on function public.rancho_admin_users() from anon;
revoke execute on function public.rancho_admin_create_user(text, text, text) from anon;
revoke execute on function public.rancho_admin_set(uuid, boolean) from anon;
revoke execute on function public.rancho_admin_remove(uuid) from anon;
revoke execute on function public.rancho_create_household(text) from anon;
revoke execute on function public.rancho_join(text) from anon;
revoke execute on function public.rancho_leave(uuid) from anon;
revoke execute on function public.rancho_new_code(uuid) from anon;
grant execute on function public.rancho_ok(), public.rancho_me(), public.rancho_in(uuid), public.rancho_my_name(),
  public.rancho_admin_users(), public.rancho_admin_create_user(text, text, text), public.rancho_admin_set(uuid, boolean),
  public.rancho_admin_remove(uuid), public.rancho_create_household(text), public.rancho_join(text),
  public.rancho_leave(uuid), public.rancho_new_code(uuid) to authenticated;

-- La función rancho-ai usa la clave secreta (service_role): en este proyecto las tablas no dan permisos automáticos
grant usage on schema public to service_role;
grant select on public.profiles, public.rancho_access to service_role;
grant select, insert, update on public.rancho_ai_usage to service_role;

-- ============================================================================
-- Puente Avanzada ↔ Rancho (v1.1.0)
-- Quien tiene una de las dos apps puede activarse la otra con un botón.
-- Si un administrador le suspendió en la otra app, no puede reactivarse solo.

alter table public.profiles add column if not exists suspended boolean not null default false;
-- Marca de suspensión en Avanzada: se pone sola cuando un administrador quita el acceso y se quita al devolverlo.
create or replace function public.profiles_suspended_flag() returns trigger
language plpgsql as $$
begin
  if old.approved and not new.approved then new.suspended := true; end if;
  if not old.approved and new.approved then new.suspended := false; end if;
  return new;
end; $$;
drop trigger if exists profiles_suspended_flag on public.profiles;
create trigger profiles_suspended_flag before update of approved on public.profiles
  for each row execute function public.profiles_suspended_flag();

-- Qué apps tiene la persona que pregunta
create or replace function public.apps_status() returns jsonb
language sql security definer stable set search_path = public as $$
  select jsonb_build_object(
    'avanzada', coalesce((select approved from public.profiles where id = auth.uid()), false),
    'avanzada_suspendida', coalesce((select suspended from public.profiles where id = auth.uid()), false),
    'rancho', public.rancho_ok(),
    'rancho_suspendido', exists (select 1 from public.rancho_access where user_id = auth.uid() and not approved));
$$;

-- Activarse Rancho teniendo Avanzada
create or replace function public.rancho_self_join() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if public.rancho_ok() then return true; end if;
  if exists (select 1 from public.rancho_access where user_id = auth.uid() and not approved) then
    raise exception 'Tu acceso a Rancho está suspendido. Habla con el administrador.';
  end if;
  if not coalesce((select approved from public.profiles where id = auth.uid()), false) then
    raise exception 'Necesitas una cuenta activa de Avanzada para activar Rancho.';
  end if;
  insert into public.rancho_access (user_id, approved) values (auth.uid(), true) on conflict (user_id) do nothing;
  return true;
end; $$;

-- Activarse Avanzada teniendo Rancho
create or replace function public.avanzada_self_join() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select approved from public.profiles where id = auth.uid()), false) then return true; end if;
  if coalesce((select suspended from public.profiles where id = auth.uid()), false) then
    raise exception 'Tu acceso a Avanzada está suspendido. Habla con el administrador.';
  end if;
  if not exists (select 1 from public.rancho_access where user_id = auth.uid() and approved) then
    raise exception 'Necesitas una cuenta activa de Rancho para activar Avanzada.';
  end if;
  update public.profiles set approved = true where id = auth.uid();
  return true;
end; $$;

revoke execute on function public.rancho_self_join() from anon;
revoke execute on function public.avanzada_self_join() from anon;
grant execute on function public.apps_status(), public.rancho_self_join(), public.avanzada_self_join() to authenticated;

-- ============================================================================
-- Varias listas de la compra y gastos (v1.3.0)
alter table public.rancho_items add column if not exists list text not null default '';

create table if not exists public.rancho_purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.rancho_households(id) on delete cascade,
  store text not null default '',
  day date not null default current_date,
  total numeric(10,2) not null default 0,
  items jsonb not null default '[]',
  note text not null default '',
  source text not null default 'ticket',
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rancho_purchases_hh on public.rancho_purchases (household_id, day desc);
alter table public.rancho_purchases enable row level security;
drop policy if exists "rancho solo mi hogar" on public.rancho_purchases;
create policy "rancho solo mi hogar" on public.rancho_purchases for all using (public.rancho_in(household_id)) with check (public.rancho_in(household_id));
drop trigger if exists rancho_purchases_touch on public.rancho_purchases;
create trigger rancho_purchases_touch before insert or update on public.rancho_purchases for each row execute function public.rancho_touch();
grant select, insert, update, delete on public.rancho_purchases to authenticated;

-- Nota a mano en cada producto (v1.4.0)
alter table public.rancho_items add column if not exists note text not null default '';

-- ============================================================================
-- Prueba de 30 días para usuarios nuevos (Avanzada y Rancho) (v1.7.0)
-- Las cuentas creadas desde ahora tienen 30 días. Al acabar se bloquean en las dos apps
-- y el administrador decide: 30 días más, para siempre o dejarlas bloqueadas.
-- Las cuentas que ya existían no cambian (access_until vacío = sin límite).
alter table public.profiles add column if not exists access_until timestamptz;
alter table public.profiles add column if not exists expired_apps text[];
alter table public.profiles add column if not exists trial_reviewed boolean not null default false;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, access_until)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', ''), now() + interval '30 days')
  on conflict (id) do nothing;
  return new;
end; $$;

-- Bloquea las pruebas vencidas, recordando qué apps tenía cada uno
create or replace function public.expire_trials() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select p.id, p.approved, exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved) as rancho
           from public.profiles p
           where p.access_until is not null and p.access_until < now() and p.role <> 'admin' and p.expired_apps is null loop
    update public.profiles set expired_apps = array_remove(array[case when r.approved then 'avanzada' end, case when r.rancho then 'rancho' end], null),
      approved = false, trial_reviewed = false where id = r.id;
    update public.rancho_access set approved = false where user_id = r.id;
    n := n + 1;
  end loop;
  return n;
end; $$;
revoke execute on function public.expire_trials() from public, anon, authenticated;

-- Qué apps tiene la persona que pregunta (ahora con la prueba)
create or replace function public.apps_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  perform public.expire_trials();
  select * into p from public.profiles where id = auth.uid();
  return jsonb_build_object(
    'avanzada', coalesce(p.approved, false),
    'avanzada_suspendida', coalesce(p.suspended, false) and p.expired_apps is null,
    'rancho', public.rancho_ok(),
    'rancho_suspendido', exists (select 1 from public.rancho_access where user_id = auth.uid() and not approved) and p.expired_apps is null,
    'prueba_terminada', p.expired_apps is not null,
    'prueba_hasta', p.access_until,
    'dias_prueba', case when p.access_until is null then null else greatest(0, ceil(extract(epoch from (p.access_until - now())) / 86400))::int end);
end; $$;

create or replace function public.rancho_me() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_trials();
  return jsonb_build_object(
    'ok', public.rancho_ok(),
    'admin', public.is_admin(),
    'name', coalesce((select name from public.profiles where id = auth.uid()), ''),
    'email', (select email from auth.users where id = auth.uid()));
end; $$;

-- Avanzada llama a touch() al entrar: también revisa las pruebas
create or replace function public.touch() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_trials();
  update public.profiles set last_seen = now() where id = auth.uid();
end; $$;

-- No dejar que alguien con la prueba vencida se reactive solo con el botón de la otra app
create or replace function public.rancho_self_join() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_trials();
  if public.rancho_ok() then return true; end if;
  if (select expired_apps is not null from public.profiles where id = auth.uid()) then
    raise exception 'Tu prueba de 30 días ha terminado. El administrador ya está avisado.';
  end if;
  if exists (select 1 from public.rancho_access where user_id = auth.uid() and not approved) then
    raise exception 'Tu acceso a Rancho está suspendido. Habla con el administrador.';
  end if;
  if not coalesce((select approved from public.profiles where id = auth.uid()), false) then
    raise exception 'Necesitas una cuenta activa de Avanzada para activar Rancho.';
  end if;
  insert into public.rancho_access (user_id, approved) values (auth.uid(), true) on conflict (user_id) do nothing;
  return true;
end; $$;

create or replace function public.avanzada_self_join() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_trials();
  if coalesce((select approved from public.profiles where id = auth.uid()), false) then return true; end if;
  if (select expired_apps is not null from public.profiles where id = auth.uid()) then
    raise exception 'Tu prueba de 30 días ha terminado. El administrador ya está avisado.';
  end if;
  if coalesce((select suspended from public.profiles where id = auth.uid()), false) then
    raise exception 'Tu acceso a Avanzada está suspendido. Habla con el administrador.';
  end if;
  if not exists (select 1 from public.rancho_access where user_id = auth.uid() and approved) then
    raise exception 'Necesitas una cuenta activa de Rancho para activar Avanzada.';
  end if;
  update public.profiles set approved = true where id = auth.uid();
  return true;
end; $$;

-- Para el administrador: quién está de prueba y quién ha terminado
create or replace function public.admin_trials()
returns table (id uuid, email text, name text, access_until timestamptz, expired boolean, reviewed boolean, apps text[], dias int)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  perform public.expire_trials();
  return query select p.id, p.email::text, coalesce(p.name, ''), p.access_until, p.expired_apps is not null, p.trial_reviewed,
      coalesce(p.expired_apps, array_remove(array[case when p.approved then 'avanzada' end,
        case when exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved) then 'rancho' end], null)),
      greatest(0, ceil(extract(epoch from (p.access_until - now())) / 86400))::int
    from public.profiles p where p.access_until is not null order by p.access_until;
end; $$;

-- p_days = 30 → 30 días más; p_days = null → para siempre. Devuelve las apps que tenía.
create or replace function public.admin_extend(uid uuid, p_days int default 30)
returns void language plpgsql security definer set search_path = public as $$
declare apps text[];
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  select expired_apps into apps from public.profiles where id = uid;
  update public.profiles set
    access_until = case when p_days is null then null else greatest(now(), coalesce(access_until, now())) + make_interval(days => p_days) end,
    approved = case when apps is not null and 'avanzada' = any(apps) then true else approved end,
    expired_apps = null, trial_reviewed = false
  where id = uid;
  if apps is not null and 'rancho' = any(apps) then
    insert into public.rancho_access (user_id, approved) values (uid, true) on conflict (user_id) do update set approved = true;
  end if;
end; $$;

-- Dejarlo bloqueado y que no vuelva a avisar
create or replace function public.admin_trial_dismiss(uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  update public.profiles set trial_reviewed = true where id = uid;
end; $$;

revoke execute on function public.admin_trials() from anon;
revoke execute on function public.admin_extend(uuid, int) from anon;
revoke execute on function public.admin_trial_dismiss(uuid) from anon;
grant execute on function public.apps_status(), public.rancho_me(), public.touch(), public.admin_trials(), public.admin_extend(uuid, int), public.admin_trial_dismiss(uuid) to authenticated;

-- Revisión automática cada hora (si el proyecto permite pg_cron; si no, se revisa al entrar en las apps)
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'expirar-pruebas';
  perform cron.schedule('expirar-pruebas', '7 * * * *', 'select public.expire_trials()');
exception when others then raise notice 'pg_cron no disponible: %', sqlerrm;
end $$;

-- Lista única de usuarios para el administrador (v1.7.1)
create or replace function public.admin_people()
returns table (id uuid, email text, name text, admin boolean, avanzada boolean, rancho boolean, access_until timestamptz,
  expired boolean, reviewed boolean, apps text[], dias int, last_seen timestamptz, created_at timestamptz)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  perform public.expire_trials();
  return query select p.id, p.email::text, coalesce(p.name, ''), p.role = 'admin' and p.approved, p.approved,
      exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved),
      p.access_until, p.expired_apps is not null, p.trial_reviewed, p.expired_apps,
      case when p.access_until is null then null else greatest(0, ceil(extract(epoch from (p.access_until - now())) / 86400))::int end,
      p.last_seen, p.created_at
    from public.profiles p order by (p.expired_apps is not null and not p.trial_reviewed) desc, p.created_at desc;
end; $$;

-- Bloquear ya a alguien (como si se le acabara la prueba); se desbloquea con admin_extend
create or replace function public.admin_block(uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  if uid = auth.uid() then raise exception 'No puedes bloquearte a ti mismo'; end if;
  if (select role = 'admin' from public.profiles where id = uid) then raise exception 'No se puede bloquear a un administrador'; end if;
  update public.profiles set access_until = now() - interval '1 second', expired_apps = null where id = uid;
  perform public.expire_trials();
  update public.profiles set trial_reviewed = true where id = uid;
end; $$;
revoke execute on function public.admin_people() from anon;
revoke execute on function public.admin_block(uuid) from anon;
grant execute on function public.admin_people(), public.admin_block(uuid) to authenticated;

-- Ocultar usuarios en la lista del administrador (v1.7.2)
alter table public.profiles add column if not exists admin_hidden boolean not null default false;
drop function if exists public.admin_people();
create or replace function public.admin_people()
returns table (id uuid, email text, name text, admin boolean, avanzada boolean, rancho boolean, access_until timestamptz,
  expired boolean, reviewed boolean, apps text[], dias int, last_seen timestamptz, created_at timestamptz, hidden boolean)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  perform public.expire_trials();
  return query select p.id, p.email::text, coalesce(p.name, ''), p.role = 'admin' and p.approved, p.approved,
      exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved),
      p.access_until, p.expired_apps is not null, p.trial_reviewed, p.expired_apps,
      case when p.access_until is null then null else greatest(0, ceil(extract(epoch from (p.access_until - now())) / 86400))::int end,
      p.last_seen, p.created_at, p.admin_hidden
    from public.profiles p order by (p.expired_apps is not null and not p.trial_reviewed) desc, p.created_at desc;
end; $$;
create or replace function public.admin_hide(uid uuid, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  update public.profiles set admin_hidden = p_hidden where id = uid;
end; $$;
revoke execute on function public.admin_people() from anon;
revoke execute on function public.admin_hide(uuid, boolean) from anon;
grant execute on function public.admin_people(), public.admin_hide(uuid, boolean) to authenticated;

-- ============================================================================
-- Instrucción: menús acordes al entrenamiento (v1.14.0)
-- Cada miembro del hogar elige si quiere su menú de Instrucción o el normal.
-- targets = {goal, kcal, protein} que calcula Instrucción.
alter table public.rancho_hh_members add column if not exists diet_mode text not null default '';
alter table public.rancho_hh_members add column if not exists targets jsonb;
create or replace function public.rancho_set_my_mode(h uuid, p_mode text, p_targets jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_mode not in ('', 'normal', 'instruccion') then raise exception 'Modo no válido'; end if;
  update public.rancho_hh_members set diet_mode = p_mode, targets = case when p_mode = 'instruccion' then p_targets else null end
    where household_id = h and user_id = auth.uid();
end; $$;
revoke execute on function public.rancho_set_my_mode(uuid, text, jsonb) from public, anon;
grant execute on function public.rancho_set_my_mode(uuid, text, jsonb) to authenticated;

-- ============================================================================
-- Permiso propio para Instrucción (v1.20.0)
-- Hasta ahora entraba cualquiera con Avanzada o Rancho. Desde aquí tiene su acceso, como Rancho.
-- La primera vez se le da a quien ya podía entrar; si se vuelve a ejecutar, no toca los accesos.
do $$
begin
  if to_regclass('public.instr_access') is null then
    create table public.instr_access (
      user_id uuid primary key references auth.users(id) on delete cascade,
      approved boolean not null default true,
      created_at timestamptz not null default now()
    );
    insert into public.instr_access (user_id, approved)
      select p.id, true from public.profiles p
      where p.approved or exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved);
    update public.profiles set expired_apps = array_append(expired_apps, 'instruccion')
      where cardinality(expired_apps) > 0 and not 'instruccion' = any(expired_apps);
  end if;
end $$;
alter table public.instr_access enable row level security;
revoke all on public.instr_access from anon, authenticated;

create or replace function public.instr_ok() returns boolean
language sql security definer stable set search_path = public as $$
  select auth.uid() is not null and (public.is_admin()
    or exists (select 1 from public.instr_access where user_id = auth.uid() and approved));
$$;

create or replace function public.expire_trials() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select p.id, p.approved, exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved) as rancho,
             exists (select 1 from public.instr_access i where i.user_id = p.id and i.approved) as instr
           from public.profiles p
           where p.access_until is not null and p.access_until < now() and p.role <> 'admin' and p.expired_apps is null loop
    update public.profiles set expired_apps = array_remove(array[case when r.approved then 'avanzada' end, case when r.rancho then 'rancho' end, case when r.instr then 'instruccion' end], null),
      approved = false, trial_reviewed = false where id = r.id;
    update public.rancho_access set approved = false where user_id = r.id;
    update public.instr_access set approved = false where user_id = r.id;
    n := n + 1;
  end loop;
  return n;
end; $$;

create or replace function public.apps_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  perform public.expire_trials();
  select * into p from public.profiles where id = auth.uid();
  return jsonb_build_object(
    'avanzada', coalesce(p.approved, false),
    'avanzada_suspendida', coalesce(p.suspended, false) and p.expired_apps is null,
    'rancho', public.rancho_ok(),
    'rancho_suspendido', exists (select 1 from public.rancho_access where user_id = auth.uid() and not approved) and p.expired_apps is null,
    'instruccion', public.instr_ok(),
    'instruccion_suspendida', exists (select 1 from public.instr_access where user_id = auth.uid() and not approved) and p.expired_apps is null,
    'prueba_terminada', p.expired_apps is not null,
    'prueba_hasta', p.access_until,
    'dias_prueba', case when p.access_until is null then null else greatest(0, ceil(extract(epoch from (p.access_until - now())) / 86400))::int end);
end; $$;

-- Activarse una app con un botón: basta con tener activa otra de la familia
create or replace function public.instr_self_join() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_trials();
  if public.instr_ok() then return true; end if;
  if (select expired_apps is not null from public.profiles where id = auth.uid()) then
    raise exception 'Tu prueba de 30 días ha terminado. El administrador ya está avisado.';
  end if;
  if exists (select 1 from public.instr_access where user_id = auth.uid() and not approved) then
    raise exception 'Tu acceso a Instrucción está suspendido. Habla con el administrador.';
  end if;
  if not (coalesce((select approved from public.profiles where id = auth.uid()), false) or public.rancho_ok()) then
    raise exception 'Necesitas una cuenta activa de Avanzada o Rancho para activar Instrucción.';
  end if;
  insert into public.instr_access (user_id, approved) values (auth.uid(), true) on conflict (user_id) do nothing;
  return true;
end; $$;

create or replace function public.rancho_self_join() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_trials();
  if public.rancho_ok() then return true; end if;
  if (select expired_apps is not null from public.profiles where id = auth.uid()) then
    raise exception 'Tu prueba de 30 días ha terminado. El administrador ya está avisado.';
  end if;
  if exists (select 1 from public.rancho_access where user_id = auth.uid() and not approved) then
    raise exception 'Tu acceso a Rancho está suspendido. Habla con el administrador.';
  end if;
  if not (coalesce((select approved from public.profiles where id = auth.uid()), false) or public.instr_ok()) then
    raise exception 'Necesitas una cuenta activa de Avanzada o Instrucción para activar Rancho.';
  end if;
  insert into public.rancho_access (user_id, approved) values (auth.uid(), true) on conflict (user_id) do nothing;
  return true;
end; $$;

create or replace function public.avanzada_self_join() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_trials();
  if coalesce((select approved from public.profiles where id = auth.uid()), false) then return true; end if;
  if (select expired_apps is not null from public.profiles where id = auth.uid()) then
    raise exception 'Tu prueba de 30 días ha terminado. El administrador ya está avisado.';
  end if;
  if coalesce((select suspended from public.profiles where id = auth.uid()), false) then
    raise exception 'Tu acceso a Avanzada está suspendido. Habla con el administrador.';
  end if;
  if not (public.rancho_ok() or public.instr_ok()) then
    raise exception 'Necesitas una cuenta activa de Rancho o Instrucción para activar Avanzada.';
  end if;
  update public.profiles set approved = true where id = auth.uid();
  return true;
end; $$;

create or replace function public.admin_trials()
returns table (id uuid, email text, name text, access_until timestamptz, expired boolean, reviewed boolean, apps text[], dias int)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  perform public.expire_trials();
  return query select p.id, p.email::text, coalesce(p.name, ''), p.access_until, p.expired_apps is not null, p.trial_reviewed,
      coalesce(p.expired_apps, array_remove(array[case when p.approved then 'avanzada' end,
        case when exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved) then 'rancho' end,
        case when exists (select 1 from public.instr_access i where i.user_id = p.id and i.approved) then 'instruccion' end], null)),
      greatest(0, ceil(extract(epoch from (p.access_until - now())) / 86400))::int
    from public.profiles p where p.access_until is not null order by p.access_until;
end; $$;

create or replace function public.admin_extend(uid uuid, p_days int default 30)
returns void language plpgsql security definer set search_path = public as $$
declare apps text[];
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  select expired_apps into apps from public.profiles where id = uid;
  update public.profiles set
    access_until = case when p_days is null then null else greatest(now(), coalesce(access_until, now())) + make_interval(days => p_days) end,
    approved = case when apps is not null and 'avanzada' = any(apps) then true else approved end,
    expired_apps = null, trial_reviewed = false
  where id = uid;
  if apps is not null and 'rancho' = any(apps) then
    insert into public.rancho_access (user_id, approved) values (uid, true) on conflict (user_id) do update set approved = true;
  end if;
  if apps is not null and 'instruccion' = any(apps) then
    insert into public.instr_access (user_id, approved) values (uid, true) on conflict (user_id) do update set approved = true;
  end if;
end; $$;

create or replace function public.instr_admin_set(uid uuid, p_approved boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  if uid = auth.uid() then raise exception 'No puedes quitarte el acceso a ti mismo'; end if;
  insert into public.instr_access (user_id, approved) values (uid, p_approved)
  on conflict (user_id) do update set approved = p_approved;
end; $$;

-- Crear usuario para Instrucción. Si el correo ya existe, solo le da acceso a Instrucción.
create or replace function public.instr_admin_create_user(p_email text, p_password text, p_name text default '')
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    uid := public.rancho_admin_create_user(p_email, p_password, p_name);
    delete from public.rancho_access where user_id = uid;
  end if;
  insert into public.instr_access (user_id, approved) values (uid, true) on conflict (user_id) do update set approved = true;
  return uid;
end; $$;

drop function if exists public.admin_people();
create or replace function public.admin_people()
returns table (id uuid, email text, name text, admin boolean, avanzada boolean, rancho boolean, instruccion boolean, access_until timestamptz,
  expired boolean, reviewed boolean, apps text[], dias int, last_seen timestamptz, created_at timestamptz, hidden boolean)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  perform public.expire_trials();
  return query select p.id, p.email::text, coalesce(p.name, ''), p.role = 'admin' and p.approved, p.approved,
      exists (select 1 from public.rancho_access a where a.user_id = p.id and a.approved),
      exists (select 1 from public.instr_access i where i.user_id = p.id and i.approved),
      p.access_until, p.expired_apps is not null, p.trial_reviewed, p.expired_apps,
      case when p.access_until is null then null else greatest(0, ceil(extract(epoch from (p.access_until - now())) / 86400))::int end,
      p.last_seen, p.created_at, p.admin_hidden
    from public.profiles p order by (p.expired_apps is not null and not p.trial_reviewed) desc, p.created_at desc;
end; $$;

revoke execute on function public.expire_trials() from public, anon, authenticated;
revoke execute on function public.admin_people(), public.instr_self_join(), public.instr_admin_set(uuid, boolean), public.instr_admin_create_user(text, text, text) from public, anon;
grant execute on function public.admin_people(), public.instr_self_join(), public.instr_admin_set(uuid, boolean), public.instr_admin_create_user(text, text, text) to authenticated;
notify pgrst, 'reload schema';
