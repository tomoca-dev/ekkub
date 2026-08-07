-- Optional Bean Ekub <-> Vaultline account bridge.
-- Apply this migration independently to BOTH Supabase projects.
-- Each application remains fully operational when no connection exists.

create extension if not exists pgcrypto;

create table if not exists public.integration_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid not null,
  remote_app text not null check (remote_app in ('ekub', 'vaultline')),
  remote_user_id uuid not null,
  status text not null default 'connected' check (status in ('connected', 'disconnected')),
  permissions jsonb not null default '{"share_summary":true,"allow_requests":true}'::jsonb,
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, remote_app)
);

create unique index if not exists integration_links_connection_user_uidx
  on public.integration_links(connection_id, user_id);
create index if not exists integration_links_remote_lookup_idx
  on public.integration_links(connection_id, remote_user_id, status);

create table if not exists public.integration_link_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  remote_app text not null check (remote_app in ('ekub', 'vaultline')),
  code_hash text not null unique,
  permissions jsonb not null default '{"share_summary":true,"allow_requests":true}'::jsonb,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists integration_link_codes_user_idx
  on public.integration_link_codes(user_id, expires_at desc);

create table if not exists public.integration_requests (
  id uuid primary key,
  connection_id uuid not null,
  local_user_id uuid not null references auth.users(id) on delete cascade,
  remote_user_id uuid not null,
  direction text not null check (direction in ('incoming', 'outgoing')),
  request_type text not null check (request_type in ('rent', 'deposit', 'housing_goal', 'maintenance')),
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'ETB',
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists integration_requests_user_idx
  on public.integration_requests(local_user_id, created_at desc);
create index if not exists integration_requests_connection_idx
  on public.integration_requests(connection_id, status);

create table if not exists public.integration_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  connection_id uuid,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists integration_audit_user_idx
  on public.integration_audit_logs(user_id, created_at desc);

create or replace function public.set_integration_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_integration_links_updated_at on public.integration_links;
create trigger set_integration_links_updated_at
before update on public.integration_links
for each row execute function public.set_integration_updated_at();

drop trigger if exists set_integration_requests_updated_at on public.integration_requests;
create trigger set_integration_requests_updated_at
before update on public.integration_requests
for each row execute function public.set_integration_updated_at();

alter table public.integration_links enable row level security;
alter table public.integration_link_codes enable row level security;
alter table public.integration_requests enable row level security;
alter table public.integration_audit_logs enable row level security;

-- Users may inspect only their own bridge records. All writes are performed by
-- the integration Edge Function with the service-role client.
drop policy if exists "integration_links_select_own" on public.integration_links;
create policy "integration_links_select_own"
on public.integration_links for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "integration_codes_select_own" on public.integration_link_codes;
create policy "integration_codes_select_own"
on public.integration_link_codes for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "integration_requests_select_own" on public.integration_requests;
create policy "integration_requests_select_own"
on public.integration_requests for select
to authenticated
using (local_user_id = auth.uid());

drop policy if exists "integration_audit_select_own" on public.integration_audit_logs;
create policy "integration_audit_select_own"
on public.integration_audit_logs for select
to authenticated
using (user_id = auth.uid());

revoke all on public.integration_links from anon, authenticated;
revoke all on public.integration_link_codes from anon, authenticated;
revoke all on public.integration_requests from anon, authenticated;
revoke all on public.integration_audit_logs from anon, authenticated;

grant select on public.integration_links to authenticated;
grant select on public.integration_link_codes to authenticated;
grant select on public.integration_requests to authenticated;
grant select on public.integration_audit_logs to authenticated;
