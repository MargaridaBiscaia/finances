-- Piggle · Conjunto partilhado e notificações
-- Colar no Supabase em SQL Editor › New query › Run. Pode correr-se mais do que uma vez.

-- Um "Conjunto" (casa) com no máximo duas pessoas
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Gastos em conjunto, acertos e fixos partilhados (cada um é um documento JSON)
create table if not exists public.joint_docs (
  id text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  kind text not null check (kind in ('entry', 'settle', 'fixo')),
  data jsonb not null,
  deleted boolean not null default false,
  created_by uuid not null default auth.uid(),
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists joint_docs_household_updated on public.joint_docs (household_id, updated_at);

-- Telemóveis que recebem as notificações
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid(),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Quem criou o documento nunca muda; a data de alteração é sempre a do servidor
create or replace function public.joint_docs_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then new.created_by := old.created_by; new.household_id := old.household_id; end if;
  return new;
end $$;
drop trigger if exists joint_docs_touch on public.joint_docs;
create trigger joint_docs_touch before insert or update on public.joint_docs for each row execute function public.joint_docs_touch();

-- É membro deste Conjunto?
create or replace function public.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where household_id = hid and user_id = auth.uid());
$$;

-- Criar um Conjunto (devolve o código para a outra pessoa entrar)
create or replace function public.create_household(p_name text) returns table (id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare c text; h uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  loop
    c := upper(substr(translate(md5(gen_random_uuid()::text || clock_timestamp()::text), '01', ''), 1, 6));
    exit when length(c) = 6 and not exists (select 1 from public.households where households.code = c);
  end loop;
  insert into public.households (code) values (c) returning households.id into h;
  insert into public.members (household_id, user_id, name) values (h, auth.uid(), coalesce(p_name, ''));
  return query select h, c;
end $$;

-- Entrar num Conjunto com o código (máximo duas pessoas)
create or replace function public.join_household(p_code text, p_name text) returns table (id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select households.id into h from public.households where households.code = upper(trim(p_code));
  if h is null then raise exception 'codigo invalido'; end if;
  if (select count(*) from public.members where household_id = h and user_id <> auth.uid()) >= 2 then raise exception 'conjunto cheio'; end if;
  insert into public.members (household_id, user_id, name) values (h, auth.uid(), coalesce(p_name, ''))
    on conflict (household_id, user_id) do update set name = excluded.name;
  return query select h, upper(trim(p_code));
end $$;

-- Regras de acesso: cada pessoa só vê o seu Conjunto e as suas notificações
alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.joint_docs enable row level security;
alter table public.push_subs enable row level security;

drop policy if exists households_read on public.households;
create policy households_read on public.households for select to authenticated using (public.is_member(id));

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (public.is_member(household_id));
drop policy if exists members_update_self on public.members;
create policy members_update_self on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists joint_docs_all on public.joint_docs;
create policy joint_docs_all on public.joint_docs for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

drop policy if exists push_subs_own on public.push_subs;
create policy push_subs_own on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, update on public.members to authenticated;
grant select on public.households to authenticated;
grant select, insert, update on public.joint_docs to authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;
revoke all on public.households, public.members, public.joint_docs, public.push_subs from anon;
