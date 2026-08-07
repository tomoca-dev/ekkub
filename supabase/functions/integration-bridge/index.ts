import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const APP_KIND = Deno.env.get('APP_KIND') ?? '';
const REMOTE_APP_KIND = Deno.env.get('REMOTE_APP_KIND') ?? '';
const REMOTE_BRIDGE_URL = Deno.env.get('REMOTE_BRIDGE_URL') ?? '';
const INTEGRATION_SHARED_SECRET = Deno.env.get('INTEGRATION_SHARED_SECRET') ?? '';
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!['ekub', 'vaultline'].includes(APP_KIND)) {
  console.error('APP_KIND must be either ekub or vaultline.');
}

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Json = Record<string, unknown>;
type Permissions = { share_summary: boolean; allow_requests: boolean; share_hub: boolean; allow_hub_actions: boolean };

function corsHeaders(request: Request) {
  const origin = request.headers.get('origin') ?? '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : (ALLOWED_ORIGINS[0] ?? '*');
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-integration-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function response(request: Request, body: Json, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), 'Content-Type': 'application/json' },
  });
}

function normalizePermissions(value: unknown): Permissions {
  const candidate = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    share_summary: candidate.share_summary !== false,
    allow_requests: candidate.allow_requests !== false,
    share_hub: candidate.share_hub !== false,
    allow_hub_actions: candidate.allow_hub_actions !== false,
  };
}

function safeNote(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 500) : '';
}


const HUB_TEMPLATES: Record<string, string> = {
  rental_deposit_ekub: 'program',
  rent_prepayment_ekub: 'program',
  tenant_savings_linked_to_rent: 'goal',
  emergency_rent_support: 'program',
  tenant_cooperative: 'program',
  landlord_maintenance_ekub: 'project',
  property_development_ekub: 'project',
  home_purchase_deposit_ekub: 'goal',
  furniture_appliance_ekub: 'goal',
  moving_cost_ekub: 'goal',
  workplace_housing_ekub: 'program',
  student_housing_ekub: 'program',
  diaspora_housing_group: 'program',
  property_owner_investment_group: 'project',
  rent_to_own_support: 'program',
  tenant_credibility_profile: 'credibility_profile',
  landlord_income_stability_ekub: 'program',
  contractor_network: 'service_provider',
  community_housing_marketplace: 'marketplace_listing',
  smart_housing_matching: 'match_request',
  automatic_housing_plan: 'housing_plan',
  combined_financial_dashboard: 'report',
  combined_reports: 'report',
  revenue_subscription_model: 'revenue_plan',
};

const HUB_STATUSES = new Set(['draft','pending','active','approved','rejected','paused','completed','cancelled']);

function safeText(value: unknown, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeMetadata(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const serialized = JSON.stringify(value);
  if (serialized.length > 12000) throw new Error('Hub item details are too large.');
  return JSON.parse(serialized) as Json;
}

function normalizeHubPayload(body: Json) {
  const templateCode = safeText(body.template_code, 80);
  const itemType = HUB_TEMPLATES[templateCode];
  if (!itemType) throw new Error('Unsupported connected-housing template.');
  const title = safeText(body.title, 180);
  if (!title) throw new Error('A title is required.');
  const amountTarget = Number(body.amount_target ?? 0);
  const amountCurrent = Number(body.amount_current ?? 0);
  if (!Number.isFinite(amountTarget) || amountTarget < 0 || !Number.isFinite(amountCurrent) || amountCurrent < 0) {
    throw new Error('Amounts must be zero or greater.');
  }
  const status = safeText(body.status, 30) || 'draft';
  if (!HUB_STATUSES.has(status)) throw new Error('Unsupported hub status.');
  return {
    item_type: itemType,
    template_code: templateCode,
    title,
    description: safeText(body.description, 1500),
    amount_target: amountTarget,
    amount_current: amountCurrent,
    currency: safeText(body.currency, 8) || 'ETB',
    status,
    visibility: body.visibility === 'private' ? 'private' : 'connected',
    metadata: safeMetadata(body.metadata),
  };
}

function randomCode(length = 10) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function secretMatches(request: Request) {
  const incoming = request.headers.get('x-integration-secret') ?? '';
  if (!incoming || !INTEGRATION_SHARED_SECRET || incoming.length !== INTEGRATION_SHARED_SECRET.length) return false;
  let mismatch = 0;
  for (let index = 0; index < incoming.length; index += 1) {
    mismatch |= incoming.charCodeAt(index) ^ INTEGRATION_SHARED_SECRET.charCodeAt(index);
  }
  return mismatch === 0;
}

async function requireUser(request: Request) {
  const authorization = request.headers.get('authorization') ?? '';
  if (!authorization.toLowerCase().startsWith('bearer ')) throw new Error('AUTH_REQUIRED');
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error('AUTH_REQUIRED');
  return data.user;
}

async function audit(userId: string | null, connectionId: string | null, action: string, metadata: Json = {}) {
  const { error } = await admin.from('integration_audit_logs').insert({
    user_id: userId,
    connection_id: connectionId,
    action,
    metadata,
  });
  if (error) console.error('Audit insert failed:', error.message);
}

async function callRemote(action: string, body: Json) {
  if (!REMOTE_BRIDGE_URL || !INTEGRATION_SHARED_SECRET) throw new Error('REMOTE_BRIDGE_NOT_CONFIGURED');
  const remoteResponse = await fetch(REMOTE_BRIDGE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-integration-secret': INTEGRATION_SHARED_SECRET,
    },
    body: JSON.stringify({ ...body, action, source_app: APP_KIND }),
  });
  const payload = await remoteResponse.json().catch(() => ({ error: 'Invalid response from remote bridge.' }));
  if (!remoteResponse.ok) throw new Error(String(payload.error || 'REMOTE_BRIDGE_ERROR'));
  return payload as Json;
}

async function getActiveLink(userId: string) {
  const { data, error } = await admin
    .from('integration_links')
    .select('*')
    .eq('user_id', userId)
    .eq('remote_app', REMOTE_APP_KIND)
    .eq('status', 'connected')
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function getEkubSummary(userId: string) {
  const { data: memberships } = await admin
    .from('group_memberships')
    .select('group_id')
    .eq('user_id', userId)
    .eq('membership_status', 'approved');

  const { data: payoutRows, error: payoutError } = await admin
    .from('payouts')
    .select('id,group_id,amount,bonus_amount,scheduled_date,status')
    .eq('user_id', userId)
    .in('status', ['scheduled', 'eligible', 'processing'])
    .order('scheduled_date', { ascending: true, nullsFirst: false })
    .limit(1);
  if (payoutError) throw payoutError;

  const { data: contributionRows, error: contributionError } = await admin
    .from('contributions')
    .select('amount,penalty_amount,due_date,status')
    .eq('user_id', userId)
    .in('status', ['due', 'submitted', 'under_review', 'late', 'missed'])
    .order('due_date', { ascending: true, nullsFirst: false });
  if (contributionError) throw contributionError;

  const nextPayout = payoutRows?.[0] ?? null;
  let currency = 'ETB';
  if (nextPayout?.group_id) {
    const { data: group } = await admin.from('groups').select('currency').eq('id', nextPayout.group_id).maybeSingle();
    currency = group?.currency || 'ETB';
  }

  const contributionDue = (contributionRows ?? []).reduce(
    (sum, row) => sum + Number(row.amount || 0) + Number(row.penalty_amount || 0),
    0,
  );

  return {
    app: 'ekub',
    currency,
    active_groups: memberships?.length ?? 0,
    expected_payout: nextPayout ? Number(nextPayout.amount || 0) + Number(nextPayout.bonus_amount || 0) : 0,
    expected_payout_date: nextPayout?.scheduled_date ?? null,
    payout_status: nextPayout?.status ?? null,
    contribution_due: contributionDue,
    next_contribution_due_date: contributionRows?.[0]?.due_date ?? null,
    generated_at: new Date().toISOString(),
  };
}

async function getVaultlineTenantIds(userId: string) {
  const tenantIds = new Set<string>();
  const { data: directTenants } = await admin.from('tenants').select('id').eq('profile_id', userId);
  (directTenants ?? []).forEach((row) => tenantIds.add(row.id));

  const { data: portalRows } = await admin
    .from('portal_access')
    .select('tenant_id')
    .eq('profile_id', userId)
    .eq('status', 'active');
  (portalRows ?? []).forEach((row) => row.tenant_id && tenantIds.add(row.tenant_id));

  if (!tenantIds.size) {
    const { data: profile } = await admin.from('profiles').select('email').eq('id', userId).maybeSingle();
    if (profile?.email) {
      const { data: emailTenants } = await admin.from('tenants').select('id').eq('email', profile.email);
      (emailTenants ?? []).forEach((row) => tenantIds.add(row.id));
    }
  }
  return [...tenantIds];
}

async function getVaultlineSummary(userId: string) {
  const tenantIds = await getVaultlineTenantIds(userId);
  if (!tenantIds.length) {
    return {
      app: 'vaultline',
      currency: 'ETB',
      rental_profile_found: false,
      active_leases: 0,
      monthly_rent: 0,
      deposit_required: 0,
      outstanding_rent: 0,
      overdue_payments: 0,
      next_due_date: null,
      generated_at: new Date().toISOString(),
    };
  }

  const { data: leases, error: leaseError } = await admin
    .from('leases')
    .select('id,monthly_rent,deposit_amount,end_date,is_active')
    .in('tenant_id', tenantIds)
    .eq('is_active', true);
  if (leaseError) throw leaseError;

  const { data: payments, error: paymentError } = await admin
    .from('payments')
    .select('amount,currency,due_date,status')
    .in('tenant_id', tenantIds)
    .neq('status', 'collected')
    .order('due_date', { ascending: true });
  if (paymentError) throw paymentError;

  const today = new Date().toISOString().slice(0, 10);
  return {
    app: 'vaultline',
    currency: payments?.[0]?.currency || 'ETB',
    rental_profile_found: true,
    active_leases: leases?.length ?? 0,
    monthly_rent: (leases ?? []).reduce((sum, row) => sum + Number(row.monthly_rent || 0), 0),
    deposit_required: (leases ?? []).reduce((sum, row) => sum + Number(row.deposit_amount || 0), 0),
    outstanding_rent: (payments ?? []).reduce((sum, row) => sum + Number(row.amount || 0), 0),
    overdue_payments: (payments ?? []).filter((row) => row.due_date && row.due_date < today).length,
    next_due_date: payments?.[0]?.due_date ?? null,
    generated_at: new Date().toISOString(),
  };
}

async function getLocalSummary(userId: string) {
  return APP_KIND === 'ekub' ? getEkubSummary(userId) : getVaultlineSummary(userId);
}


async function hubEvent(itemId: string, connectionId: string, userId: string, eventType: string, note = '', metadata: Json = {}) {
  const { error } = await admin.from('integration_hub_events').insert({
    item_id: itemId,
    connection_id: connectionId,
    local_user_id: userId,
    event_type: eventType,
    note: safeText(note, 500),
    metadata,
  });
  if (error) console.error('Hub event insert failed:', error.message);
}

async function getLocalMatches(userId: string, body: Json) {
  const location = safeText(body.location, 100).toLowerCase();
  const bedrooms = Number(body.bedrooms ?? 0);
  const budget = Number(body.budget ?? 0);
  const matches: Array<Json> = [];

  const { data: listings } = await admin
    .from('integration_hub_items')
    .select('id,title,description,amount_target,currency,status,metadata,created_at')
    .eq('local_user_id', userId)
    .eq('template_code', 'community_housing_marketplace')
    .in('status', ['active','approved']);
  for (const row of listings ?? []) {
    const meta = (row.metadata && typeof row.metadata === 'object' ? row.metadata : {}) as Record<string, unknown>;
    const rowLocation = String(meta.location ?? '').toLowerCase();
    const rowBedrooms = Number(meta.bedrooms ?? 0);
    const rowPrice = Number(meta.monthly_rent ?? row.amount_target ?? 0);
    if (location && rowLocation && !rowLocation.includes(location)) continue;
    if (bedrooms > 0 && rowBedrooms > 0 && rowBedrooms < bedrooms) continue;
    if (budget > 0 && rowPrice > 0 && rowPrice > budget) continue;
    matches.push({ source: 'connected_marketplace', ...row });
  }

  if (APP_KIND === 'vaultline') {
    const { data: units } = await admin
      .from('units')
      .select('id,unit_code,unit_type,bedrooms,bathrooms,floor_area,is_occupied,properties(name,city,neighborhood)')
      .eq('is_occupied', false)
      .limit(50);
    for (const unit of units ?? []) {
      const propertyRaw = unit.properties as unknown;
      const property = (Array.isArray(propertyRaw) ? propertyRaw[0] : propertyRaw) as Record<string, unknown> | null;
      const city = String(property?.city ?? '');
      const neighborhood = String(property?.neighborhood ?? '');
      const searchable = `${city} ${neighborhood}`.toLowerCase();
      if (location && !searchable.includes(location)) continue;
      if (bedrooms > 0 && Number(unit.bedrooms ?? 0) < bedrooms) continue;
      matches.push({
        source: 'vaultline_inventory',
        id: unit.id,
        title: `${String(property?.name ?? 'Property')} · ${unit.unit_code}`,
        description: `${unit.unit_type || 'Unit'} in ${neighborhood || city || 'listed location'}`,
        amount_target: 0,
        currency: 'ETB',
        status: 'active',
        metadata: {
          property_name: property?.name ?? '', city, neighborhood,
          unit_code: unit.unit_code, unit_type: unit.unit_type,
          bedrooms: unit.bedrooms, bathrooms: unit.bathrooms, floor_area: unit.floor_area,
          pricing_note: 'Contact the property manager for current rent.',
        },
      });
    }
  }
  return matches.slice(0, 40);
}

async function handleInternal(request: Request, action: string, body: Json) {
  if (!secretMatches(request)) return response(request, { error: 'Invalid bridge secret.' }, 401);
  if (body.source_app !== REMOTE_APP_KIND) return response(request, { error: 'Unexpected source application.' }, 403);

  if (action === 'internal_redeem_code') {
    const code = String(body.code ?? '').trim().toUpperCase();
    const requesterUserId = String(body.requester_user_id ?? '');
    const requesterPermissions = normalizePermissions(body.requester_permissions);
    if (!code || !requesterUserId) return response(request, { error: 'Missing link information.' }, 400);

    const codeHash = await sha256(code);
    const { data: codeRow, error } = await admin
      .from('integration_link_codes')
      .select('*')
      .eq('code_hash', codeHash)
      .eq('remote_app', REMOTE_APP_KIND)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    if (error) return response(request, { error: error.message }, 500);
    if (!codeRow) return response(request, { error: 'The connection code is invalid or expired.' }, 404);

    const existingLink = await getActiveLink(codeRow.user_id);
    if (existingLink) {
      try {
        await callRemote('internal_disconnect', {
          connection_id: existingLink.connection_id,
          requester_user_id: codeRow.user_id,
          target_user_id: existingLink.remote_user_id,
        });
      } catch (disconnectError) {
        console.error('Previous remote connection cleanup failed:', disconnectError);
      }
      await admin.from('integration_links').update({
        status: 'disconnected',
        disconnected_at: new Date().toISOString(),
      }).eq('id', existingLink.id);
    }

    const connectionId = crypto.randomUUID();
    const { error: upsertError } = await admin.from('integration_links').upsert({
      user_id: codeRow.user_id,
      connection_id: connectionId,
      remote_app: REMOTE_APP_KIND,
      remote_user_id: requesterUserId,
      status: 'connected',
      permissions: normalizePermissions(codeRow.permissions),
      connected_at: new Date().toISOString(),
      disconnected_at: null,
    }, { onConflict: 'user_id,remote_app' });
    if (upsertError) return response(request, { error: upsertError.message }, 500);

    await admin.from('integration_link_codes').update({ used_at: new Date().toISOString() }).eq('id', codeRow.id);
    await audit(codeRow.user_id, connectionId, 'connection_approved', { remote_app: REMOTE_APP_KIND });

    return response(request, {
      connection_id: connectionId,
      source_user_id: codeRow.user_id,
      source_permissions: normalizePermissions(codeRow.permissions),
      requester_permissions: requesterPermissions,
    });
  }

  const connectionId = String(body.connection_id ?? '');
  const requesterUserId = String(body.requester_user_id ?? '');
  const targetUserId = String(body.target_user_id ?? '');
  if (!connectionId || !requesterUserId || !targetUserId) {
    return response(request, { error: 'Missing connection identity.' }, 400);
  }

  const { data: link, error: linkError } = await admin
    .from('integration_links')
    .select('*')
    .eq('connection_id', connectionId)
    .eq('user_id', targetUserId)
    .eq('remote_user_id', requesterUserId)
    .eq('remote_app', REMOTE_APP_KIND)
    .eq('status', 'connected')
    .maybeSingle();
  if (linkError) return response(request, { error: linkError.message }, 500);
  if (!link) return response(request, { error: 'Connection not found.' }, 404);

  if (action === 'internal_get_summary') {
    const permissions = normalizePermissions(link.permissions);
    if (!permissions.share_summary) return response(request, { error: 'Summary sharing is disabled by the connected user.' }, 403);
    const summary = await getLocalSummary(targetUserId);
    await audit(targetUserId, connectionId, 'summary_shared', { with_app: REMOTE_APP_KIND });
    return response(request, { summary });
  }

  if (action === 'internal_disconnect') {
    await admin.from('integration_links').update({ status: 'disconnected', disconnected_at: new Date().toISOString() }).eq('id', link.id);
    await audit(targetUserId, connectionId, 'connection_disconnected_remote', { by_app: REMOTE_APP_KIND });
    return response(request, { disconnected: true });
  }

  if (action === 'internal_create_request') {
    const permissions = normalizePermissions(link.permissions);
    if (!permissions.allow_requests) return response(request, { error: 'The connected user does not allow integration requests.' }, 403);
    const requestId = String(body.request_id ?? '');
    const requestType = String(body.request_type ?? '');
    const amount = Number(body.amount ?? 0);
    if (!requestId || !['rent', 'deposit', 'housing_goal', 'maintenance'].includes(requestType) || !Number.isFinite(amount) || amount <= 0) {
      return response(request, { error: 'Invalid request details.' }, 400);
    }
    const { error } = await admin.from('integration_requests').upsert({
      id: requestId,
      connection_id: connectionId,
      local_user_id: targetUserId,
      remote_user_id: requesterUserId,
      direction: 'incoming',
      request_type: requestType,
      amount,
      currency: String(body.currency || 'ETB').slice(0, 8),
      note: safeNote(body.note),
      status: 'pending',
    });
    if (error) return response(request, { error: error.message }, 500);
    await audit(targetUserId, connectionId, 'request_received', { request_id: requestId, request_type: requestType, amount });
    return response(request, { created: true });
  }

  if (action === 'internal_update_request') {
    const requestId = String(body.request_id ?? '');
    const status = String(body.status ?? '');
    if (!requestId || !['approved', 'rejected', 'cancelled'].includes(status)) return response(request, { error: 'Invalid request update.' }, 400);
    const { data: localRequest } = await admin
      .from('integration_requests')
      .select('*')
      .eq('id', requestId)
      .eq('connection_id', connectionId)
      .eq('local_user_id', targetUserId)
      .maybeSingle();
    if (!localRequest) return response(request, { error: 'Request not found.' }, 404);
    await admin.from('integration_requests').update({ status }).eq('id', requestId);
    await audit(targetUserId, connectionId, 'request_updated_remote', { request_id: requestId, status });
    return response(request, { updated: true });
  }



  if (action === 'internal_create_hub_item') {
    const permissions = normalizePermissions(link.permissions);
    if (!permissions.allow_hub_actions) return response(request, { error: 'Connected Housing Hub actions are disabled.' }, 403);
    const itemId = String(body.item_id ?? '');
    if (!itemId) return response(request, { error: 'Missing hub item identity.' }, 400);
    const payload = normalizeHubPayload(body);
    const { error } = await admin.from('integration_hub_items').upsert({
      id: itemId,
      connection_id: connectionId,
      local_user_id: targetUserId,
      remote_user_id: requesterUserId,
      direction: 'incoming',
      origin_app: String(body.origin_app || REMOTE_APP_KIND),
      ...payload,
    });
    if (error) return response(request, { error: error.message }, 500);
    await hubEvent(itemId, connectionId, targetUserId, 'item_received', '', { template_code: payload.template_code });
    await audit(targetUserId, connectionId, 'hub_item_received', { item_id: itemId, template_code: payload.template_code });
    return response(request, { created: true });
  }

  if (action === 'internal_update_hub_item') {
    const permissions = normalizePermissions(link.permissions);
    if (!permissions.allow_hub_actions) return response(request, { error: 'Connected Housing Hub actions are disabled.' }, 403);
    const itemId = String(body.item_id ?? '');
    const { data: item } = await admin.from('integration_hub_items').select('*')
      .eq('id', itemId).eq('connection_id', connectionId).eq('local_user_id', targetUserId).maybeSingle();
    if (!item) return response(request, { error: 'Hub item not found.' }, 404);
    const payload = normalizeHubPayload({ ...item, ...body });
    const { error } = await admin.from('integration_hub_items').update(payload).eq('id', itemId);
    if (error) return response(request, { error: error.message }, 500);
    await hubEvent(itemId, connectionId, targetUserId, 'item_updated_remote', safeNote(body.event_note), { status: payload.status });
    await audit(targetUserId, connectionId, 'hub_item_updated_remote', { item_id: itemId, status: payload.status });
    return response(request, { updated: true });
  }

  if (action === 'internal_get_matches') {
    const permissions = normalizePermissions(link.permissions);
    if (!permissions.share_hub) return response(request, { error: 'Connected Housing Hub sharing is disabled.' }, 403);
    const matches = await getLocalMatches(targetUserId, body);
    await audit(targetUserId, connectionId, 'housing_matches_shared', { count: matches.length });
    return response(request, { matches });
  }

  return response(request, { error: 'Unsupported internal action.' }, 400);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(request) });
  if (request.method !== 'POST') return response(request, { error: 'Method not allowed.' }, 405);

  try {
    const body = await request.json().catch(() => ({})) as Json;
    const action = String(body.action ?? '');

    if (action.startsWith('internal_')) return await handleInternal(request, action, body);

    const user = await requireUser(request);

    if (action === 'create_link_code') {
      const permissions = normalizePermissions(body.permissions);
      await admin.from('integration_link_codes').delete().eq('user_id', user.id).eq('remote_app', REMOTE_APP_KIND).is('used_at', null);
      let code = '';
      let inserted = false;
      for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
        code = randomCode();
        const codeHash = await sha256(code);
        const { error } = await admin.from('integration_link_codes').insert({
          user_id: user.id,
          remote_app: REMOTE_APP_KIND,
          code_hash: codeHash,
          permissions,
          expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        });
        inserted = !error;
      }
      if (!inserted) return response(request, { error: 'Unable to generate a unique code.' }, 500);
      await audit(user.id, null, 'connection_code_created', { remote_app: REMOTE_APP_KIND });
      return response(request, { code, expires_in_seconds: 600, remote_app: REMOTE_APP_KIND });
    }

    if (action === 'redeem_link_code') {
      const code = String(body.code ?? '').trim().toUpperCase();
      if (code.length < 8) return response(request, { error: 'Enter the full connection code.' }, 400);

      const recentCutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { count } = await admin
        .from('integration_audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('action', 'connection_code_redeem_attempt')
        .gte('created_at', recentCutoff);
      if ((count ?? 0) >= 8) return response(request, { error: 'Too many attempts. Try again later.' }, 429);
      await audit(user.id, null, 'connection_code_redeem_attempt', { remote_app: REMOTE_APP_KIND });

      const permissions = normalizePermissions(body.permissions);
      const existingLink = await getActiveLink(user.id);
      if (existingLink) {
        try {
          await callRemote('internal_disconnect', {
            connection_id: existingLink.connection_id,
            requester_user_id: user.id,
            target_user_id: existingLink.remote_user_id,
          });
        } catch (disconnectError) {
          console.error('Previous remote connection cleanup failed:', disconnectError);
        }
        await admin.from('integration_links').update({
          status: 'disconnected',
          disconnected_at: new Date().toISOString(),
        }).eq('id', existingLink.id);
      }

      const remote = await callRemote('internal_redeem_code', {
        code,
        requester_user_id: user.id,
        requester_permissions: permissions,
      });

      const connectionId = String(remote.connection_id);
      const remoteUserId = String(remote.source_user_id);
      const { error } = await admin.from('integration_links').upsert({
        user_id: user.id,
        connection_id: connectionId,
        remote_app: REMOTE_APP_KIND,
        remote_user_id: remoteUserId,
        status: 'connected',
        permissions,
        connected_at: new Date().toISOString(),
        disconnected_at: null,
      }, { onConflict: 'user_id,remote_app' });
      if (error) return response(request, { error: error.message }, 500);
      await audit(user.id, connectionId, 'connection_completed', { remote_app: REMOTE_APP_KIND });
      return response(request, { connected: true, connection_id: connectionId, remote_app: REMOTE_APP_KIND });
    }

    if (action === 'get_status') {
      const link = await getActiveLink(user.id);
      const { data: requests } = await admin
        .from('integration_requests')
        .select('*')
        .eq('local_user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(25);
      const { data: auditRows } = await admin
        .from('integration_audit_logs')
        .select('id,action,metadata,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(15);
      return response(request, { link, requests: requests ?? [], audit: auditRows ?? [], app: APP_KIND, remote_app: REMOTE_APP_KIND });
    }

    const link = await getActiveLink(user.id);
    if (!link) return response(request, { error: `No connected ${REMOTE_APP_KIND} account.` }, 404);

    if (action === 'get_remote_summary') {
      const remote = await callRemote('internal_get_summary', {
        connection_id: link.connection_id,
        requester_user_id: user.id,
        target_user_id: link.remote_user_id,
      });
      await audit(user.id, link.connection_id, 'remote_summary_viewed', { remote_app: REMOTE_APP_KIND });
      return response(request, { summary: remote.summary });
    }

    if (action === 'disconnect') {
      await admin.from('integration_links').update({ status: 'disconnected', disconnected_at: new Date().toISOString() }).eq('id', link.id);
      let remoteDisconnected = true;
      try {
        await callRemote('internal_disconnect', {
          connection_id: link.connection_id,
          requester_user_id: user.id,
          target_user_id: link.remote_user_id,
        });
      } catch (error) {
        remoteDisconnected = false;
        console.error('Remote disconnect failed:', error);
      }
      await audit(user.id, link.connection_id, 'connection_disconnected', { remote_app: REMOTE_APP_KIND, remote_disconnected: remoteDisconnected });
      return response(request, { disconnected: true, remote_disconnected: remoteDisconnected });
    }

    if (action === 'create_request') {
      const requestType = String(body.request_type ?? '');
      const amount = Number(body.amount ?? 0);
      if (!['rent', 'deposit', 'housing_goal', 'maintenance'].includes(requestType) || !Number.isFinite(amount) || amount <= 0) {
        return response(request, { error: 'Enter a valid request type and amount.' }, 400);
      }
      const requestId = crypto.randomUUID();
      const payload = {
        id: requestId,
        connection_id: link.connection_id,
        local_user_id: user.id,
        remote_user_id: link.remote_user_id,
        direction: 'outgoing',
        request_type: requestType,
        amount,
        currency: String(body.currency || 'ETB').slice(0, 8),
        note: safeNote(body.note),
        status: 'pending',
      };
      const { error } = await admin.from('integration_requests').insert(payload);
      if (error) return response(request, { error: error.message }, 500);
      try {
        await callRemote('internal_create_request', {
          connection_id: link.connection_id,
          requester_user_id: user.id,
          target_user_id: link.remote_user_id,
          request_id: requestId,
          request_type: requestType,
          amount,
          currency: payload.currency,
          note: payload.note,
        });
      } catch (remoteError) {
        await admin.from('integration_requests').delete().eq('id', requestId);
        throw remoteError;
      }
      await audit(user.id, link.connection_id, 'request_sent', { request_id: requestId, request_type: requestType, amount });
      return response(request, { created: true, request_id: requestId });
    }

    if (action === 'update_request') {
      const requestId = String(body.request_id ?? '');
      const status = String(body.status ?? '');
      const { data: localRequest } = await admin
        .from('integration_requests')
        .select('*')
        .eq('id', requestId)
        .eq('local_user_id', user.id)
        .maybeSingle();
      if (!localRequest) return response(request, { error: 'Request not found.' }, 404);
      const allowed = localRequest.direction === 'incoming'
        ? ['approved', 'rejected'].includes(status)
        : status === 'cancelled';
      if (!allowed || localRequest.status !== 'pending') return response(request, { error: 'This request cannot be updated that way.' }, 400);

      await admin.from('integration_requests').update({ status }).eq('id', requestId);
      try {
        await callRemote('internal_update_request', {
          connection_id: link.connection_id,
          requester_user_id: user.id,
          target_user_id: link.remote_user_id,
          request_id: requestId,
          status,
        });
      } catch (remoteError) {
        await admin.from('integration_requests').update({ status: 'pending' }).eq('id', requestId);
        throw remoteError;
      }
      await audit(user.id, link.connection_id, 'request_updated', { request_id: requestId, status });
      return response(request, { updated: true });
    }



    if (action === 'get_hub_items') {
      const { data: items, error } = await admin.from('integration_hub_items').select('*')
        .eq('local_user_id', user.id).eq('connection_id', link.connection_id)
        .order('created_at', { ascending: false }).limit(250);
      if (error) return response(request, { error: error.message }, 500);
      const itemIds = (items ?? []).map((item) => item.id);
      let events: unknown[] = [];
      if (itemIds.length) {
        const { data } = await admin.from('integration_hub_events').select('*')
          .eq('local_user_id', user.id).in('item_id', itemIds)
          .order('created_at', { ascending: false }).limit(150);
        events = data ?? [];
      }
      return response(request, { items: items ?? [], events });
    }

    if (action === 'create_hub_item') {
      const permissions = normalizePermissions(link.permissions);
      if (!permissions.allow_hub_actions) return response(request, { error: 'Connected Housing Hub actions are disabled for this account.' }, 403);
      const itemId = crypto.randomUUID();
      const payload = normalizeHubPayload(body);
      const localPayload = {
        id: itemId,
        connection_id: link.connection_id,
        local_user_id: user.id,
        remote_user_id: link.remote_user_id,
        direction: 'outgoing',
        origin_app: APP_KIND,
        ...payload,
      };
      const { error } = await admin.from('integration_hub_items').insert(localPayload);
      if (error) return response(request, { error: error.message }, 500);
      try {
        await callRemote('internal_create_hub_item', {
          connection_id: link.connection_id,
          requester_user_id: user.id,
          target_user_id: link.remote_user_id,
          item_id: itemId,
          origin_app: APP_KIND,
          ...payload,
        });
      } catch (remoteError) {
        await admin.from('integration_hub_items').delete().eq('id', itemId);
        throw remoteError;
      }
      await hubEvent(itemId, link.connection_id, user.id, 'item_created', safeNote(body.event_note), { template_code: payload.template_code });
      await audit(user.id, link.connection_id, 'hub_item_created', { item_id: itemId, template_code: payload.template_code });
      return response(request, { created: true, item_id: itemId });
    }

    if (action === 'update_hub_item') {
      const itemId = String(body.item_id ?? '');
      const { data: item } = await admin.from('integration_hub_items').select('*')
        .eq('id', itemId).eq('local_user_id', user.id).eq('connection_id', link.connection_id).maybeSingle();
      if (!item) return response(request, { error: 'Hub item not found.' }, 404);
      const payload = normalizeHubPayload({ ...item, ...body });
      const { error } = await admin.from('integration_hub_items').update(payload).eq('id', itemId);
      if (error) return response(request, { error: error.message }, 500);
      try {
        await callRemote('internal_update_hub_item', {
          connection_id: link.connection_id,
          requester_user_id: user.id,
          target_user_id: link.remote_user_id,
          item_id: itemId,
          ...payload,
          event_note: safeNote(body.event_note),
        });
      } catch (remoteError) {
        await admin.from('integration_hub_items').update({
          item_type: item.item_type,
          template_code: item.template_code,
          title: item.title,
          description: item.description,
          amount_target: item.amount_target,
          amount_current: item.amount_current,
          currency: item.currency,
          status: item.status,
          visibility: item.visibility,
          metadata: item.metadata,
        }).eq('id', itemId);
        console.error('Remote hub update failed:', remoteError);
        return response(request, { error: 'The update was rolled back because the remote copy could not be synchronized.' }, 502);
      }
      await hubEvent(itemId, link.connection_id, user.id, 'item_updated', safeNote(body.event_note), { status: payload.status });
      await audit(user.id, link.connection_id, 'hub_item_updated', { item_id: itemId, status: payload.status });
      return response(request, { updated: true });
    }

    if (action === 'get_remote_matches') {
      const remote = await callRemote('internal_get_matches', {
        connection_id: link.connection_id,
        requester_user_id: user.id,
        target_user_id: link.remote_user_id,
        location: safeText(body.location, 100),
        bedrooms: Number(body.bedrooms ?? 0),
        budget: Number(body.budget ?? 0),
      });
      await audit(user.id, link.connection_id, 'housing_matches_viewed', { remote_app: REMOTE_APP_KIND });
      return response(request, { matches: remote.matches ?? [] });
    }

    return response(request, { error: 'Unsupported action.' }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected integration error.';
    if (message === 'AUTH_REQUIRED') return response(request, { error: 'Sign in is required.' }, 401);
    if (message === 'REMOTE_BRIDGE_NOT_CONFIGURED') return response(request, { error: 'The remote bridge is not configured yet.' }, 503);
    console.error(error);
    return response(request, { error: message }, 500);
  }
});
