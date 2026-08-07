-- Connected Housing Hub v2
-- Apply AFTER the optional bridge migration in both Supabase projects.
-- The core Ekub and Vaultline products remain independent; these records are
-- only used after a user explicitly connects the two accounts.

create extension if not exists pgcrypto;

alter table public.integration_links
  alter column permissions set default '{"share_summary":true,"allow_requests":true,"share_hub":true,"allow_hub_actions":true}'::jsonb;

alter table public.integration_link_codes
  alter column permissions set default '{"share_summary":true,"allow_requests":true,"share_hub":true,"allow_hub_actions":true}'::jsonb;

update public.integration_links
set permissions = jsonb_build_object(
  'share_summary', coalesce((permissions->>'share_summary')::boolean, true),
  'allow_requests', coalesce((permissions->>'allow_requests')::boolean, true),
  'share_hub', coalesce((permissions->>'share_hub')::boolean, true),
  'allow_hub_actions', coalesce((permissions->>'allow_hub_actions')::boolean, true)
);

create table if not exists public.integration_hub_items (
  id uuid primary key,
  connection_id uuid not null,
  local_user_id uuid not null references auth.users(id) on delete cascade,
  remote_user_id uuid not null,
  direction text not null check (direction in ('incoming','outgoing')),
  origin_app text not null check (origin_app in ('ekub','vaultline')),
  item_type text not null check (item_type in (
    'program','goal','project','credibility_profile','service_provider',
    'marketplace_listing','match_request','housing_plan','report','revenue_plan'
  )),
  template_code text not null check (template_code in (
    'rental_deposit_ekub','rent_prepayment_ekub','tenant_savings_linked_to_rent',
    'emergency_rent_support','tenant_cooperative','landlord_maintenance_ekub',
    'property_development_ekub','home_purchase_deposit_ekub','furniture_appliance_ekub',
    'moving_cost_ekub','workplace_housing_ekub','student_housing_ekub',
    'diaspora_housing_group','property_owner_investment_group','rent_to_own_support',
    'tenant_credibility_profile','landlord_income_stability_ekub','contractor_network',
    'community_housing_marketplace','smart_housing_matching','automatic_housing_plan',
    'combined_financial_dashboard','combined_reports','revenue_subscription_model'
  )),
  title text not null,
  description text,
  amount_target numeric(16,2) not null default 0 check (amount_target >= 0),
  amount_current numeric(16,2) not null default 0 check (amount_current >= 0),
  currency text not null default 'ETB',
  status text not null default 'draft' check (status in (
    'draft','pending','active','approved','rejected','paused','completed','cancelled'
  )),
  visibility text not null default 'connected' check (visibility in ('private','connected')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists integration_hub_items_user_idx
  on public.integration_hub_items(local_user_id, created_at desc);
create index if not exists integration_hub_items_connection_idx
  on public.integration_hub_items(connection_id, status, template_code);
create index if not exists integration_hub_items_type_idx
  on public.integration_hub_items(item_type, template_code);

create table if not exists public.integration_hub_events (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.integration_hub_items(id) on delete cascade,
  connection_id uuid not null,
  local_user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists integration_hub_events_user_idx
  on public.integration_hub_events(local_user_id, created_at desc);
create index if not exists integration_hub_events_item_idx
  on public.integration_hub_events(item_id, created_at desc);

create or replace function public.set_integration_hub_updated_at()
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

drop trigger if exists set_integration_hub_items_updated_at on public.integration_hub_items;
create trigger set_integration_hub_items_updated_at
before update on public.integration_hub_items
for each row execute function public.set_integration_hub_updated_at();

alter table public.integration_hub_items enable row level security;
alter table public.integration_hub_events enable row level security;

drop policy if exists "integration_hub_items_select_own" on public.integration_hub_items;
create policy "integration_hub_items_select_own"
on public.integration_hub_items for select
to authenticated
using (local_user_id = auth.uid());

drop policy if exists "integration_hub_events_select_own" on public.integration_hub_events;
create policy "integration_hub_events_select_own"
on public.integration_hub_events for select
to authenticated
using (local_user_id = auth.uid());

revoke all on public.integration_hub_items from anon, authenticated;
revoke all on public.integration_hub_events from anon, authenticated;
grant select on public.integration_hub_items to authenticated;
grant select on public.integration_hub_events to authenticated;
