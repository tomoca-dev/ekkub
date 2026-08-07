-- Bean Ekub authoritative schema — phases 1–5
-- Run on a fresh Supabase project or after RESET_BEFORE_SCHEMA.sql.
create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_url text,
  bio text,
  preferred_theme text not null default 'fintech' check (preferred_theme in ('fintech','gold','neon')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
  group_type text not null check (group_type in ('community','workplace','family','corporate')),
  rotation_mode text not null check (rotation_mode in ('fixed','random','bidding','emergency')),
  contribution_amount numeric(14,2) not null check (contribution_amount > 0),
  currency text not null default 'ETB',
  frequency text not null check (frequency in ('weekly','monthly')),
  start_date date not null default current_date,
  max_members integer check (max_members is null or max_members > 1),
  owner_id uuid not null references auth.users(id) on delete restrict,
  is_locked boolean not null default false,
  status text not null default 'active' check (status in ('draft','active','paused','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_rules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null unique references public.groups(id) on delete cascade,
  grace_period_days integer not null default 2 check (grace_period_days >= 0),
  late_penalty_amount numeric(14,2) not null default 0 check (late_penalty_amount >= 0),
  approval_required boolean not null default true,
  allow_bidding boolean not null default false,
  allow_emergency_priority boolean not null default false,
  visibility text not null default 'members' check (visibility in ('private','members','public')),
  payout_confirmation_required boolean not null default true,
  quorum_percent numeric(5,2) not null default 50 check (quorum_percent between 0 and 100),
  majority_percent numeric(5,2) not null default 50 check (majority_percent between 0 and 100),
  replacement_policy text,
  withdrawal_policy text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_memberships (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','treasurer','member')),
  membership_status text not null default 'pending' check (membership_status in ('invited','pending','approved','denied','blocked','frozen','exited','completed')),
  position_number integer,
  joined_at timestamptz,
  security_deposit_paid boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(group_id,user_id)
);

create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','denied','blocked','cancelled')),
  message text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(group_id,user_id)
);

create table if not exists public.contribution_cycles (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  cycle_number integer not null,
  due_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  status text not null default 'open' check (status in ('draft','open','closed','cancelled')),
  generated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(group_id,cycle_number)
);

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  cycle_id uuid references public.contribution_cycles(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  due_date date,
  amount numeric(14,2) not null check (amount >= 0),
  penalty_amount numeric(14,2) not null default 0 check (penalty_amount >= 0),
  status text not null default 'due' check (status in ('due','submitted','under_review','approved','rejected','late','missed','waived')),
  payment_reference text,
  payment_proof_url text,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(cycle_id,user_id)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  contribution_id uuid references public.contributions(id) on delete set null,
  payout_id uuid,
  transaction_type text not null check (transaction_type in ('contribution','penalty','bonus','payout','refund','adjustment')),
  direction text not null check (direction in ('inflow','outflow')),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'ETB',
  status text not null default 'pending' check (status in ('pending','posted','reversed','failed')),
  reference_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.rotation_cycles (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  cycle_number integer not null,
  mode text not null check (mode in ('fixed','random','bidding','emergency')),
  seed text,
  status text not null default 'draft' check (status in ('draft','open','locked','completed','cancelled')),
  generated_by uuid references auth.users(id) on delete set null,
  generated_at timestamptz,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(group_id,cycle_number)
);

create table if not exists public.bids (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  rotation_cycle_id uuid references public.rotation_cycles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(14,2) not null check (amount >= 0),
  status text not null default 'active' check (status in ('active','accepted','rejected','withdrawn','expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(rotation_cycle_id,user_id),
  unique(group_id,user_id)
);

create table if not exists public.emergency_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  rotation_cycle_id uuid references public.rotation_cycles(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  evidence_url text,
  priority_score integer not null default 1 check (priority_score between 1 and 100),
  status text not null default 'pending' check (status in ('pending','under_review','approved','denied','withdrawn')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rotation_positions (
  id uuid primary key default gen_random_uuid(),
  rotation_cycle_id uuid not null references public.rotation_cycles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sequence_number integer not null,
  priority_source text not null default 'standard' check (priority_source in ('standard','fixed','random','bid','emergency','override')),
  bid_amount numeric(14,2) not null default 0,
  emergency_score integer not null default 0,
  status text not null default 'queued' check (status in ('queued','eligible','paid','skipped','cancelled')),
  created_at timestamptz not null default now(),
  unique(rotation_cycle_id,user_id),
  unique(rotation_cycle_id,sequence_number)
);

create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  rotation_cycle_id uuid references public.rotation_cycles(id) on delete set null,
  rotation_position_id uuid references public.rotation_positions(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  sequence_number integer,
  scheduled_date date,
  amount numeric(14,2) not null check (amount >= 0),
  bonus_amount numeric(14,2) not null default 0,
  status text not null default 'scheduled' check (status in ('scheduled','eligible','processing','paid','delayed','disputed','cancelled')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.transactions drop constraint if exists transactions_payout_id_fkey;
alter table public.transactions add constraint transactions_payout_id_fkey foreign key (payout_id) references public.payouts(id) on delete set null;

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  vote_type text not null default 'general' check (vote_type in ('general','rule_change','member_removal','emergency','payout_override')),
  status text not null default 'open' check (status in ('draft','open','passed','rejected','closed','archived')),
  closes_at timestamptz,
  quorum_percent numeric(5,2),
  majority_percent numeric(5,2),
  outcome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vote_ballots (
  id uuid primary key default gen_random_uuid(),
  vote_id uuid not null references public.votes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  choice text not null check (choice in ('yes','no','abstain')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(vote_id,user_id)
);

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  target_user_id uuid references auth.users(id) on delete set null,
  title text not null,
  description text,
  evidence_url text,
  status text not null default 'open' check (status in ('open','under_review','resolved','closed','archived')),
  assigned_to uuid references auth.users(id) on delete set null,
  resolution_notes text,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dispute_comments (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  comment text not null,
  attachment_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  type text not null default 'info',
  title text not null,
  body text,
  action_url text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  group_id uuid references public.groups(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_notifications boolean not null default true,
  push_notifications boolean not null default false,
  payment_reminders boolean not null default true,
  governance_alerts boolean not null default true,
  compact_mode boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Updated-at triggers
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','groups','group_rules','group_memberships','join_requests','contribution_cycles','contributions','rotation_cycles','bids','emergency_requests','payouts','votes','vote_ballots','disputes']
  LOOP
    EXECUTE format('drop trigger if exists set_%I_updated_at on public.%I', t, t);
    EXECUTE format('create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  END LOOP;
END $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,full_name,phone)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),new.raw_user_meta_data->>'phone')
  on conflict(id) do nothing;
  insert into public.user_settings(user_id) values(new.id) on conflict(user_id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_group_member(_group_id uuid, _user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.group_memberships gm where gm.group_id=_group_id and gm.user_id=_user_id and gm.membership_status='approved');
$$;
create or replace function public.has_group_role(_group_id uuid, _roles text[], _user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.group_memberships gm where gm.group_id=_group_id and gm.user_id=_user_id and gm.membership_status='approved' and gm.role=any(_roles));
$$;

create or replace function public.audit_action(_group_id uuid, _action text, _entity_type text default null, _entity_id text default null, _metadata jsonb default '{}'::jsonb)
returns void language sql security definer set search_path=public as $$
  insert into public.audit_logs(group_id,actor_id,action,entity_type,entity_id,metadata)
  values(_group_id,auth.uid(),_action,_entity_type,_entity_id,_metadata);
$$;

create or replace function public.create_group_with_owner(
  _name text, _description text, _group_type text, _rotation_mode text,
  _contribution_amount numeric, _currency text, _frequency text, _max_members integer default null
) returns public.groups language plpgsql security definer set search_path=public as $$
declare g public.groups;
begin
  insert into public.groups(name,description,group_type,rotation_mode,contribution_amount,currency,frequency,max_members,owner_id)
  values(_name,_description,_group_type,_rotation_mode,_contribution_amount,coalesce(_currency,'ETB'),_frequency,_max_members,auth.uid()) returning * into g;
  insert into public.group_rules(group_id,allow_bidding,allow_emergency_priority) values(g.id,_rotation_mode='bidding',_rotation_mode='emergency');
  insert into public.group_memberships(group_id,user_id,role,membership_status,joined_at) values(g.id,auth.uid(),'owner','approved',now());
  perform public.audit_action(g.id,'group.created','group',g.id::text,jsonb_build_object('rotation_mode',_rotation_mode));
  return g;
end; $$;

create or replace function public.generate_contribution_cycle(_group_id uuid, _due_date date default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare g public.groups; cid uuid; next_no int;
begin
  if not public.has_group_role(_group_id,array['owner','admin','treasurer']) then raise exception 'Not authorized'; end if;
  select * into g from public.groups where id=_group_id for update;
  select coalesce(max(cycle_number),0)+1 into next_no from public.contribution_cycles where group_id=_group_id;
  insert into public.contribution_cycles(group_id,cycle_number,due_date,amount,status,generated_by)
  values(_group_id,next_no,coalesce(_due_date,case when g.frequency='weekly' then current_date+7 else current_date+30 end),g.contribution_amount,'open',auth.uid()) returning id into cid;
  insert into public.contributions(group_id,cycle_id,user_id,due_date,amount,status)
  select _group_id,cid,gm.user_id,(select due_date from public.contribution_cycles where id=cid),g.contribution_amount,'due'
  from public.group_memberships gm where gm.group_id=_group_id and gm.membership_status='approved'
  on conflict(cycle_id,user_id) do nothing;
  perform public.audit_action(_group_id,'contribution_cycle.generated','contribution_cycle',cid::text,jsonb_build_object('cycle_number',next_no));
  return cid;
end; $$;

create or replace function public.submit_contribution(_contribution_id uuid, _reference text default null, _proof_url text default null)
returns public.contributions language plpgsql security definer set search_path=public as $$
declare c public.contributions;
begin
  update public.contributions set status='submitted',payment_reference=_reference,payment_proof_url=_proof_url,submitted_at=now()
  where id=_contribution_id and user_id=auth.uid() and status in ('due','late','rejected') returning * into c;
  if c.id is null then raise exception 'Contribution not found or not submittable'; end if;
  perform public.audit_action(c.group_id,'contribution.submitted','contribution',c.id::text,'{}');
  return c;
end; $$;

create or replace function public.review_contribution(_contribution_id uuid, _decision text, _note text default null)
returns public.contributions language plpgsql security definer set search_path=public as $$
declare c public.contributions;
begin
  select * into c from public.contributions where id=_contribution_id;
  if c.id is null or not public.has_group_role(c.group_id,array['owner','admin','treasurer']) then raise exception 'Not authorized'; end if;
  if _decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  update public.contributions set status=_decision,reviewed_by=auth.uid(),reviewed_at=now(),review_note=_note where id=_contribution_id returning * into c;
  if _decision='approved' then
    insert into public.transactions(group_id,user_id,contribution_id,transaction_type,direction,amount,currency,status,reference_id)
    select c.group_id,c.user_id,c.id,'contribution','inflow',c.amount+coalesce(c.penalty_amount,0),g.currency,'posted',c.payment_reference from public.groups g where g.id=c.group_id;
  end if;
  perform public.audit_action(c.group_id,'contribution.'||_decision,'contribution',c.id::text,jsonb_build_object('note',_note));
  return c;
end; $$;

create or replace function public.generate_rotation_cycle(_group_id uuid, _lock boolean default true)
returns uuid language plpgsql security definer set search_path=public as $$
declare g public.groups; rcid uuid; next_no int; member_count int;
begin
  if not public.has_group_role(_group_id,array['owner','admin','treasurer']) then raise exception 'Not authorized'; end if;
  select * into g from public.groups where id=_group_id for update;
  if g.is_locked then raise exception 'Group is locked'; end if;
  select count(*) into member_count from public.group_memberships where group_id=_group_id and membership_status='approved';
  if member_count=0 then raise exception 'No approved members'; end if;
  select coalesce(max(cycle_number),0)+1 into next_no from public.rotation_cycles where group_id=_group_id;
  insert into public.rotation_cycles(group_id,cycle_number,mode,seed,status,generated_by,generated_at,locked_at)
  values(_group_id,next_no,g.rotation_mode,gen_random_uuid()::text,case when _lock then 'locked' else 'open' end,auth.uid(),now(),case when _lock then now() end) returning id into rcid;

  if g.rotation_mode='fixed' then
    insert into public.rotation_positions(rotation_cycle_id,group_id,user_id,sequence_number,priority_source)
    select rcid,_group_id,user_id,row_number() over(order by coalesce(position_number,2147483647),joined_at,user_id),'fixed'
    from public.group_memberships where group_id=_group_id and membership_status='approved';
  elsif g.rotation_mode='random' then
    insert into public.rotation_positions(rotation_cycle_id,group_id,user_id,sequence_number,priority_source)
    select rcid,_group_id,user_id,row_number() over(order by md5(user_id::text||(select seed from public.rotation_cycles where id=rcid))),'random'
    from public.group_memberships where group_id=_group_id and membership_status='approved';
  elsif g.rotation_mode='bidding' then
    insert into public.rotation_positions(rotation_cycle_id,group_id,user_id,sequence_number,priority_source,bid_amount)
    select rcid,_group_id,gm.user_id,row_number() over(order by coalesce(b.amount,0) desc,gm.joined_at,gm.user_id),case when b.amount is null then 'standard' else 'bid' end,coalesce(b.amount,0)
    from public.group_memberships gm left join public.bids b on b.group_id=_group_id and b.user_id=gm.user_id and b.status in ('active','accepted')
    where gm.group_id=_group_id and gm.membership_status='approved';
  else
    insert into public.rotation_positions(rotation_cycle_id,group_id,user_id,sequence_number,priority_source,emergency_score)
    select rcid,_group_id,gm.user_id,row_number() over(order by coalesce(er.priority_score,0) desc,gm.joined_at,gm.user_id),case when er.priority_score is null then 'standard' else 'emergency' end,coalesce(er.priority_score,0)
    from public.group_memberships gm left join lateral (
      select max(priority_score) priority_score from public.emergency_requests e where e.group_id=_group_id and e.user_id=gm.user_id and e.status='approved'
    ) er on true where gm.group_id=_group_id and gm.membership_status='approved';
  end if;

  insert into public.payouts(group_id,rotation_cycle_id,rotation_position_id,user_id,sequence_number,scheduled_date,amount,bonus_amount,status)
  select _group_id,rcid,rp.id,rp.user_id,rp.sequence_number,
    case when g.frequency='weekly' then current_date+(rp.sequence_number*7) else (current_date+(rp.sequence_number*30)) end,
    g.contribution_amount*member_count,rp.bid_amount,'scheduled'
  from public.rotation_positions rp where rp.rotation_cycle_id=rcid;
  perform public.audit_action(_group_id,'rotation.generated','rotation_cycle',rcid::text,jsonb_build_object('mode',g.rotation_mode,'locked',_lock));
  return rcid;
end; $$;

create or replace function public.close_vote(_vote_id uuid)
returns public.votes language plpgsql security definer set search_path=public as $$
declare v public.votes; yes_count int; no_count int; total_count int; eligible int; q numeric; m numeric;
begin
  select * into v from public.votes where id=_vote_id;
  if v.id is null or not public.has_group_role(v.group_id,array['owner','admin']) then raise exception 'Not authorized'; end if;
  select count(*) filter(where choice='yes'),count(*) filter(where choice='no'),count(*) into yes_count,no_count,total_count from public.vote_ballots where vote_id=_vote_id;
  select count(*) into eligible from public.group_memberships where group_id=v.group_id and membership_status='approved';
  select coalesce(v.quorum_percent,gr.quorum_percent),coalesce(v.majority_percent,gr.majority_percent) into q,m from public.group_rules gr where gr.group_id=v.group_id;
  update public.votes set status=case when eligible=0 or total_count*100.0/eligible<q then 'rejected' when yes_count*100.0/greatest(yes_count+no_count,1)>=m then 'passed' else 'rejected' end,
    outcome=jsonb_build_object('yes',yes_count,'no',no_count,'total',total_count,'eligible',eligible)::text where id=_vote_id returning * into v;
  perform public.audit_action(v.group_id,'vote.closed','vote',v.id::text,jsonb_build_object('status',v.status));
  return v;
end; $$;

create or replace function public.resolve_dispute(_dispute_id uuid, _resolution text)
returns public.disputes language plpgsql security definer set search_path=public as $$
declare d public.disputes;
begin
  select * into d from public.disputes where id=_dispute_id;
  if d.id is null or not public.has_group_role(d.group_id,array['owner','admin']) then raise exception 'Not authorized'; end if;
  update public.disputes set status='resolved',resolution_notes=_resolution,resolved_by=auth.uid(),resolved_at=now() where id=_dispute_id returning * into d;
  perform public.audit_action(d.group_id,'dispute.resolved','dispute',d.id::text,'{}');
  return d;
end; $$;

create or replace function public.mark_notifications_read(_group_id uuid default null)
returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  update public.notifications set is_read=true,read_at=now() where user_id=auth.uid() and is_read=false and (_group_id is null or group_id=_group_id);
  get diagnostics n=row_count; return n;
end; $$;

-- Views
create or replace view public.group_health_view with (security_invoker=true) as
select g.id group_id,g.name group_name,
 count(distinct gm.user_id) total_members,
 count(distinct gm.user_id) filter(where gm.membership_status='approved') approved_members,
 count(distinct gm.user_id) filter(where gm.membership_status in ('blocked','frozen')) flagged_members,
 count(distinct c.id) total_contributions,
 count(distinct c.id) filter(where c.status='approved') approved_contributions,
 count(distinct c.id) filter(where c.status='late') late_contributions,
 count(distinct c.id) filter(where c.status='missed') missed_contributions,
 count(distinct d.id) total_disputes,
 count(distinct d.id) filter(where d.status in ('open','under_review')) active_disputes,
 count(distinct p.id) total_payouts,
 count(distinct p.id) filter(where p.status='paid') paid_payouts,
 count(distinct p.id) filter(where p.status in ('delayed','disputed')) payout_issues,
 coalesce(round(avg(case when c.status='approved' then 100 when c.status='submitted' then 70 when c.status='late' then 40 when c.status='missed' then 0 else 50 end)::numeric,2),100) payment_compliance_score,
 coalesce(round(count(distinct c.id) filter(where c.status='approved')*100.0/nullif(count(distinct c.id),0),2),100) approval_rate,
 coalesce(round(count(distinct d.id) filter(where d.status in ('open','under_review'))*100.0/nullif(greatest(count(distinct gm.user_id),1),0),2),0) dispute_rate,
 case when count(distinct c.id) filter(where c.status='missed')>3 or count(distinct d.id) filter(where d.status in ('open','under_review'))>2 then 'high'
      when count(distinct c.id) filter(where c.status='late')>3 then 'medium' else 'low' end risk_level
from public.groups g
left join public.group_memberships gm on gm.group_id=g.id
left join public.contributions c on c.group_id=g.id
left join public.disputes d on d.group_id=g.id
left join public.payouts p on p.group_id=g.id
group by g.id,g.name;

create or replace view public.member_reputation_view with (security_invoker=true) as
select gm.group_id,gm.user_id,
 count(c.id) total_contributions,
 count(c.id) filter(where c.status='approved') approved_contributions,
 count(c.id) filter(where c.status='late') late_contributions,
 count(c.id) filter(where c.status='missed') missed_contributions,
 greatest(0,least(100,coalesce(round(count(c.id) filter(where c.status='approved')*100.0/nullif(count(c.id),0),0),100)-count(c.id) filter(where c.status='late')*4-count(c.id) filter(where c.status='missed')*12)) reputation_score
from public.group_memberships gm left join public.contributions c on c.group_id=gm.group_id and c.user_id=gm.user_id
group by gm.group_id,gm.user_id;

-- Indexes
create index if not exists idx_memberships_group on public.group_memberships(group_id,membership_status);
create index if not exists idx_memberships_user on public.group_memberships(user_id);
create index if not exists idx_contributions_group_user on public.contributions(group_id,user_id,status);
create index if not exists idx_payouts_group_user on public.payouts(group_id,user_id,status);
create index if not exists idx_notifications_user on public.notifications(user_id,is_read,created_at desc);
create index if not exists idx_rotation_positions_cycle on public.rotation_positions(rotation_cycle_id,sequence_number);
create index if not exists idx_audit_group_created on public.audit_logs(group_id,created_at desc);

-- RLS
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['profiles','groups','group_rules','group_memberships','join_requests','contribution_cycles','contributions','transactions','rotation_cycles','rotation_positions','bids','emergency_requests','payouts','votes','vote_ballots','disputes','dispute_comments','notifications','audit_logs','user_settings']
 LOOP EXECUTE format('alter table public.%I enable row level security',t); END LOOP;
END $$;

-- Drop/recreate policies to make schema rerunnable
DO $$ DECLARE r record; BEGIN FOR r IN select schemaname,tablename,policyname from pg_policies where schemaname='public' LOOP EXECUTE format('drop policy if exists %I on %I.%I',r.policyname,r.schemaname,r.tablename); END LOOP; END $$;

create policy profiles_select on public.profiles for select to authenticated using(id=auth.uid() or exists(select 1 from public.group_memberships a join public.group_memberships b on a.group_id=b.group_id where a.user_id=auth.uid() and a.membership_status='approved' and b.user_id=profiles.id));
create policy profiles_insert on public.profiles for insert to authenticated with check(id=auth.uid());
create policy profiles_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy settings_own on public.user_settings for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

create policy groups_select on public.groups for select to authenticated using(owner_id=auth.uid() or public.is_group_member(id) or status='active');
create policy groups_insert on public.groups for insert to authenticated with check(owner_id=auth.uid());
create policy groups_update on public.groups for update to authenticated using(public.has_group_role(id,array['owner','admin'])) with check(public.has_group_role(id,array['owner','admin']));
create policy groups_delete on public.groups for delete to authenticated using(owner_id=auth.uid());

create policy rules_select on public.group_rules for select to authenticated using(public.is_group_member(group_id));
create policy rules_manage on public.group_rules for all to authenticated using(public.has_group_role(group_id,array['owner','admin'])) with check(public.has_group_role(group_id,array['owner','admin']));

create policy memberships_select on public.group_memberships for select to authenticated using(user_id=auth.uid() or public.is_group_member(group_id) or public.has_group_role(group_id,array['owner','admin','treasurer']));
create policy memberships_insert on public.group_memberships for insert to authenticated with check(user_id=auth.uid() or public.has_group_role(group_id,array['owner','admin']));
create policy memberships_update on public.group_memberships for update to authenticated using(public.has_group_role(group_id,array['owner','admin']) or user_id=auth.uid()) with check(public.has_group_role(group_id,array['owner','admin']) or user_id=auth.uid());

create policy join_select on public.join_requests for select to authenticated using(user_id=auth.uid() or public.has_group_role(group_id,array['owner','admin']));
create policy join_insert on public.join_requests for insert to authenticated with check(user_id=auth.uid());
create policy join_update on public.join_requests for update to authenticated using(user_id=auth.uid() or public.has_group_role(group_id,array['owner','admin']));

create policy cycles_select on public.contribution_cycles for select to authenticated using(public.is_group_member(group_id));
create policy cycles_manage on public.contribution_cycles for all to authenticated using(public.has_group_role(group_id,array['owner','admin','treasurer'])) with check(public.has_group_role(group_id,array['owner','admin','treasurer']));
create policy contributions_select on public.contributions for select to authenticated using(user_id=auth.uid() or public.is_group_member(group_id));
create policy contributions_insert on public.contributions for insert to authenticated with check(user_id=auth.uid() or public.has_group_role(group_id,array['owner','admin','treasurer']));
create policy contributions_update on public.contributions for update to authenticated using(user_id=auth.uid() or public.has_group_role(group_id,array['owner','admin','treasurer']));
create policy transactions_select on public.transactions for select to authenticated using(user_id=auth.uid() or public.is_group_member(group_id));
create policy transactions_manage on public.transactions for all to authenticated using(public.has_group_role(group_id,array['owner','admin','treasurer'])) with check(public.has_group_role(group_id,array['owner','admin','treasurer']));

create policy rotation_cycles_select on public.rotation_cycles for select to authenticated using(public.is_group_member(group_id));
create policy rotation_cycles_manage on public.rotation_cycles for all to authenticated using(public.has_group_role(group_id,array['owner','admin','treasurer'])) with check(public.has_group_role(group_id,array['owner','admin','treasurer']));
create policy positions_select on public.rotation_positions for select to authenticated using(public.is_group_member(group_id));
create policy positions_manage on public.rotation_positions for all to authenticated using(public.has_group_role(group_id,array['owner','admin','treasurer'])) with check(public.has_group_role(group_id,array['owner','admin','treasurer']));
create policy bids_select on public.bids for select to authenticated using(user_id=auth.uid() or public.is_group_member(group_id));
create policy bids_insert on public.bids for insert to authenticated with check(user_id=auth.uid() and public.is_group_member(group_id));
create policy bids_update on public.bids for update to authenticated using(user_id=auth.uid() or public.has_group_role(group_id,array['owner','admin']));
create policy emergencies_select on public.emergency_requests for select to authenticated using(user_id=auth.uid() or public.is_group_member(group_id));
create policy emergencies_insert on public.emergency_requests for insert to authenticated with check(user_id=auth.uid() and public.is_group_member(group_id));
create policy emergencies_update on public.emergency_requests for update to authenticated using(user_id=auth.uid() or public.has_group_role(group_id,array['owner','admin']));
create policy payouts_select on public.payouts for select to authenticated using(user_id=auth.uid() or public.is_group_member(group_id));
create policy payouts_manage on public.payouts for all to authenticated using(public.has_group_role(group_id,array['owner','admin','treasurer'])) with check(public.has_group_role(group_id,array['owner','admin','treasurer']));

create policy votes_select on public.votes for select to authenticated using(public.is_group_member(group_id));
create policy votes_insert on public.votes for insert to authenticated with check(created_by=auth.uid() and public.is_group_member(group_id));
create policy votes_update on public.votes for update to authenticated using(created_by=auth.uid() or public.has_group_role(group_id,array['owner','admin']));
create policy ballots_select on public.vote_ballots for select to authenticated using(exists(select 1 from public.votes v where v.id=vote_id and public.is_group_member(v.group_id)));
create policy ballots_insert on public.vote_ballots for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.votes v where v.id=vote_id and v.status='open' and public.is_group_member(v.group_id)));
create policy ballots_update on public.vote_ballots for update to authenticated using(user_id=auth.uid());

create policy disputes_select on public.disputes for select to authenticated using(public.is_group_member(group_id));
create policy disputes_insert on public.disputes for insert to authenticated with check(created_by=auth.uid() and public.is_group_member(group_id));
create policy disputes_update on public.disputes for update to authenticated using(created_by=auth.uid() or public.has_group_role(group_id,array['owner','admin']));
create policy comments_select on public.dispute_comments for select to authenticated using(exists(select 1 from public.disputes d where d.id=dispute_id and public.is_group_member(d.group_id)));
create policy comments_insert on public.dispute_comments for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.disputes d where d.id=dispute_id and public.is_group_member(d.group_id)));

create policy notifications_own on public.notifications for select to authenticated using(user_id=auth.uid());
create policy notifications_update on public.notifications for update to authenticated using(user_id=auth.uid());
create policy notifications_insert on public.notifications for insert to authenticated with check(user_id=auth.uid() or (group_id is not null and public.has_group_role(group_id,array['owner','admin','treasurer'])));
create policy audit_select on public.audit_logs for select to authenticated using(group_id is null or public.has_group_role(group_id,array['owner','admin','treasurer']));
create policy audit_insert on public.audit_logs for insert to authenticated with check(actor_id=auth.uid());

-- Grants for RPCs/views
grant select on public.group_health_view,public.member_reputation_view to authenticated;
grant execute on function public.create_group_with_owner(text,text,text,text,numeric,text,text,integer) to authenticated;
grant execute on function public.generate_contribution_cycle(uuid,date) to authenticated;
grant execute on function public.submit_contribution(uuid,text,text) to authenticated;
grant execute on function public.review_contribution(uuid,text,text) to authenticated;
grant execute on function public.generate_rotation_cycle(uuid,boolean) to authenticated;
grant execute on function public.close_vote(uuid) to authenticated;
grant execute on function public.resolve_dispute(uuid,text) to authenticated;
grant execute on function public.mark_notifications_read(uuid) to authenticated;
