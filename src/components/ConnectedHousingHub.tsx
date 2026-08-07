import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, BriefcaseBusiness, Building2, Calculator, CheckCircle2, Download, HandCoins, Home, LoaderCircle, Plus, RefreshCw, Search, ShieldCheck, Store, Users } from 'lucide-react';
import { invokeIntegration } from '../lib/integration';

type HubItem = {
  id: string;
  direction: 'incoming' | 'outgoing';
  origin_app: 'ekub' | 'vaultline';
  item_type: string;
  template_code: string;
  title: string;
  description: string | null;
  amount_target: number;
  amount_current: number;
  currency: string;
  status: string;
  metadata: Record<string, any>;
  created_at: string;
};

type Template = { code: string; number: number; title: string; group: string; description: string };

const templates: Template[] = [
  { number: 1, code: 'rental_deposit_ekub', title: 'Rental-deposit Ekub', group: 'Housing finance', description: 'Plan and track an Ekub-backed rental deposit.' },
  { number: 2, code: 'rent_prepayment_ekub', title: 'Rent-prepayment Ekub', group: 'Housing finance', description: 'Prepare several months of advance rent.' },
  { number: 3, code: 'tenant_savings_linked_to_rent', title: 'Tenant savings linked to rent', group: 'Housing finance', description: 'Link a savings target to current rent obligations.' },
  { number: 4, code: 'emergency_rent_support', title: 'Emergency rent-support Ekub', group: 'Community support', description: 'Create a controlled emergency housing support program.' },
  { number: 5, code: 'tenant_cooperative', title: 'Tenant cooperative', group: 'Community support', description: 'Fund shared improvements and services for tenants.' },
  { number: 6, code: 'landlord_maintenance_ekub', title: 'Landlord maintenance Ekub', group: 'Property funding', description: 'Build a reserve for major property maintenance.' },
  { number: 7, code: 'property_development_ekub', title: 'Property-development Ekub', group: 'Property funding', description: 'Track a collective property-development funding project.' },
  { number: 8, code: 'home_purchase_deposit_ekub', title: 'Home-purchase deposit Ekub', group: 'Housing finance', description: 'Save toward a home-purchase deposit.' },
  { number: 9, code: 'furniture_appliance_ekub', title: 'Furniture and appliance Ekub', group: 'Housing finance', description: 'Fund furniture and household appliances.' },
  { number: 10, code: 'moving_cost_ekub', title: 'Moving-cost Ekub', group: 'Housing finance', description: 'Prepare deposits, transport and setup expenses.' },
  { number: 11, code: 'workplace_housing_ekub', title: 'Workplace housing Ekub', group: 'Special programs', description: 'Create an employee housing-support program.' },
  { number: 12, code: 'student_housing_ekub', title: 'Student housing Ekub', group: 'Special programs', description: 'Fund student rent, deposits and relocation.' },
  { number: 13, code: 'diaspora_housing_group', title: 'Diaspora-supported housing group', group: 'Special programs', description: 'Coordinate transparent diaspora housing support.' },
  { number: 14, code: 'property_owner_investment_group', title: 'Property-owner investment group', group: 'Property funding', description: 'Track contributions and approvals for a property project.' },
  { number: 15, code: 'rent_to_own_support', title: 'Rent-to-own support', group: 'Housing finance', description: 'Track rent and ownership contribution milestones.' },
  { number: 16, code: 'tenant_credibility_profile', title: 'Tenant credibility profile', group: 'Trust and access', description: 'Create a user-controlled housing-readiness profile.' },
  { number: 17, code: 'landlord_income_stability_ekub', title: 'Landlord income-stability Ekub', group: 'Property funding', description: 'Build reserves for irregular property expenses.' },
  { number: 18, code: 'contractor_network', title: 'Contractor and maintenance network', group: 'Marketplace', description: 'Publish or connect a verified housing service provider.' },
  { number: 19, code: 'community_housing_marketplace', title: 'Community housing marketplace', group: 'Marketplace', description: 'Publish connected housing, room or service opportunities.' },
  { number: 20, code: 'smart_housing_matching', title: 'Smart matching', group: 'Planning and intelligence', description: 'Match housing requirements with connected inventory.' },
  { number: 21, code: 'automatic_housing_plan', title: 'Automatic housing plan', group: 'Planning and intelligence', description: 'Calculate the gap, monthly plan and estimated completion.' },
  { number: 22, code: 'combined_financial_dashboard', title: 'Combined financial dashboard', group: 'Reporting', description: 'Save a combined Ekub and rental position snapshot.' },
  { number: 23, code: 'combined_reports', title: 'Combined reports', group: 'Reporting', description: 'Create and export connected-housing reports.' },
  { number: 24, code: 'revenue_subscription_model', title: 'Revenue and subscription model', group: 'Business tools', description: 'Configure a subscription, commission or service-fee model.' },
];

const fmtMoney = (value: unknown, currency = 'ETB') => `${currency} ${new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(Number(value || 0))}`;
const emptyForm = { title: '', description: '', amount_target: '', amount_current: '', target_date: '', location: '', monthly_contribution: '', monthly_income: '', monthly_rent: '', bedrooms: '', audience: '', contact: '', provider_category: '', pricing_model: '', notes: '' };

export default function ConnectedHousingHub() {
  const [tab, setTab] = useState('dashboard');
  const [items, setItems] = useState<HubItem[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [selected, setSelected] = useState<Template>(templates[0]);
  const [form, setForm] = useState(emptyForm);
  const [planner, setPlanner] = useState({ target: '', current: '', monthly: '', income: '', rent: '', target_date: '' });
  const [matchForm, setMatchForm] = useState({ location: '', bedrooms: '', budget: '' });
  const [matches, setMatches] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>('load');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const [hub, remote] = await Promise.all([
      invokeIntegration('get_hub_items'),
      invokeIntegration('get_remote_summary').catch(() => ({ summary: null })),
    ]);
    setItems(hub.items || []);
    setEvents(hub.events || []);
    setSummary(remote.summary || null);
  }, []);

  const run = useCallback(async (key: string, task: () => Promise<void>) => {
    setBusy(key); setMessage('');
    try { await task(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Connected Housing Hub action failed.'); }
    finally { setBusy(null); }
  }, []);

  useEffect(() => { void run('load', load); }, [load, run]);

  const active = useMemo(() => items.filter((item) => ['active', 'approved', 'pending'].includes(item.status)), [items]);
  const targetTotal = useMemo(() => active.reduce((sum, item) => sum + Number(item.amount_target || 0), 0), [active]);
  const fundedTotal = useMemo(() => active.reduce((sum, item) => sum + Number(item.amount_current || 0), 0), [active]);
  const groups = useMemo(() => [...new Set(templates.map((item) => item.group))], []);

  const selectTemplate = (template: Template) => {
    setSelected(template);
    setForm({ ...emptyForm, title: template.title, description: template.description });
    setTab('create');
  };

  const createItem = () => run('create', async () => {
    const metadata = {
      target_date: form.target_date || null,
      location: form.location,
      monthly_contribution: Number(form.monthly_contribution || 0),
      monthly_income: Number(form.monthly_income || 0),
      monthly_rent: Number(form.monthly_rent || 0),
      bedrooms: Number(form.bedrooms || 0),
      audience: form.audience,
      contact: form.contact,
      provider_category: form.provider_category,
      pricing_model: form.pricing_model,
      notes: form.notes,
    };
    await invokeIntegration('create_hub_item', {
      template_code: selected.code,
      title: form.title || selected.title,
      description: form.description,
      amount_target: Number(form.amount_target || 0),
      amount_current: Number(form.amount_current || 0),
      currency: 'ETB', status: 'active', visibility: 'connected', metadata,
      event_note: `Created from ${selected.title}`,
    });
    setForm(emptyForm); await load(); setTab('dashboard');
  });

  const updateStatus = (item: HubItem, status: string) => run(`status-${item.id}`, async () => {
    await invokeIntegration('update_hub_item', { item_id: item.id, ...item, status, event_note: `Status changed to ${status}` });
    await load();
  });

  const savePlan = () => run('plan', async () => {
    const target = Number(planner.target || 0), current = Number(planner.current || 0), monthly = Number(planner.monthly || 0);
    if (target <= 0 || monthly <= 0) throw new Error('Enter a target and monthly contribution greater than zero.');
    const gap = Math.max(0, target - current);
    const months = Math.ceil(gap / monthly);
    await invokeIntegration('create_hub_item', {
      template_code: 'automatic_housing_plan', title: 'Automatic housing plan',
      description: `Estimated ${months} month plan for a ${fmtMoney(target)} target.`,
      amount_target: target, amount_current: current, currency: 'ETB', status: 'active',
      metadata: { ...planner, monthly_contribution: monthly, monthly_income: Number(planner.income || 0), monthly_rent: Number(planner.rent || 0), gap, estimated_months: months },
    });
    await load();
  });

  const searchMatches = () => run('matches', async () => {
    const data = await invokeIntegration('get_remote_matches', { location: matchForm.location, bedrooms: Number(matchForm.bedrooms || 0), budget: Number(matchForm.budget || 0) });
    setMatches(data.matches || []);
    await invokeIntegration('create_hub_item', {
      template_code: 'smart_housing_matching', title: `Housing match: ${matchForm.location || 'All locations'}`,
      description: `${(data.matches || []).length} potential matches returned.`, amount_target: Number(matchForm.budget || 0), amount_current: 0,
      status: 'completed', metadata: { ...matchForm, result_count: (data.matches || []).length },
    });
    await load();
  });

  const saveSnapshot = (code: 'combined_financial_dashboard' | 'combined_reports') => run('snapshot', async () => {
    await invokeIntegration('create_hub_item', {
      template_code: code,
      title: code === 'combined_reports' ? 'Combined housing report' : 'Combined financial dashboard snapshot',
      description: `Snapshot generated ${new Date().toLocaleString()}.`, amount_target: targetTotal, amount_current: fundedTotal,
      status: 'completed', metadata: { local_items: items.length, active_items: active.length, remote_summary: summary, generated_at: new Date().toISOString() },
    });
    await load();
  });

  const exportCsv = () => {
    const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const rows = [['Number','Idea','Title','Direction','Status','Target','Current','Currency','Created']];
    items.forEach((item) => rows.push([String(templates.find((t) => t.code === item.template_code)?.number || ''), item.template_code, item.title, item.direction, item.status, String(item.amount_target), String(item.amount_current), item.currency, item.created_at]));
    const blob = new Blob([rows.map((row) => row.map(quote).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'connected-housing-report.csv'; anchor.click(); URL.revokeObjectURL(url);
  };

  const gap = Math.max(0, Number(planner.target || 0) - Number(planner.current || 0));
  const months = Number(planner.monthly || 0) > 0 ? Math.ceil(gap / Number(planner.monthly)) : 0;

  return (
    <section className="rounded-[30px] border border-white/8 bg-[var(--card-2)] p-5 md:p-7">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div><div className="flex items-center gap-3"><span className="icon-wrap"><Home size={20} /></span><div><h3 className="text-xl font-semibold">Connected Housing Hub</h3><p className="mt-1 text-sm text-[var(--muted)]">All 24 combined ideas, available only while this account is connected. Core Ekub continues to work separately.</p></div></div></div>
        <button className="action-btn-secondary" onClick={() => void run('refresh', load)} disabled={Boolean(busy)}><RefreshCw size={15} className={busy === 'refresh' ? 'animate-spin' : ''} /> Refresh</button>
      </div>
      {message && <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">{message}</div>}

      <div className="mt-6 flex flex-wrap gap-2">
        {[['dashboard','Dashboard'],['catalog','24 ideas'],['planner','Planner & matching'],['marketplace','Marketplace'],['reports','Reports'],['create','Create']].map(([key,label]) => <button key={key} onClick={() => setTab(key)} className={`rounded-full border px-4 py-2 text-xs ${tab === key ? 'border-[var(--accent-1)] bg-[var(--accent-soft)]' : 'border-white/10 bg-black/10 text-[var(--muted)]'}`}>{label}</button>)}
      </div>

      {busy === 'load' ? <div className="mt-6 flex items-center gap-3 p-8 text-[var(--muted)]"><LoaderCircle className="animate-spin" size={18} /> Loading the hub...</div> : null}

      {tab === 'dashboard' && busy !== 'load' && <div className="mt-6 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Metric icon={<BriefcaseBusiness size={18}/>} label="Active workflows" value={String(active.length)} /><Metric icon={<HandCoins size={18}/>} label="Total targets" value={fmtMoney(targetTotal)} /><Metric icon={<CheckCircle2 size={18}/>} label="Recorded progress" value={fmtMoney(fundedTotal)} /><Metric icon={<Building2 size={18}/>} label="Remote rent/deposit" value={fmtMoney(Number(summary?.outstanding_rent || 0) + Number(summary?.deposit_required || 0), summary?.currency)} /></div>
        <ItemList items={items.slice(0, 12)} busy={busy} onStatus={updateStatus} />
      </div>}

      {tab === 'catalog' && <div className="mt-6 space-y-7">{groups.map((group) => <div key={group}><h4 className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--muted)]">{group}</h4><div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{templates.filter((item) => item.group === group).map((template) => <button key={template.code} onClick={() => selectTemplate(template)} className="rounded-2xl border border-white/8 bg-black/10 p-4 text-left hover:border-[var(--accent-1)]/50"><div className="text-xs text-[var(--accent-1)]">Idea {template.number}</div><div className="mt-1 font-semibold">{template.title}</div><div className="mt-2 text-sm text-[var(--muted)]">{template.description}</div></button>)}</div></div>)}</div>}

      {tab === 'create' && <div className="mt-6 grid gap-5 xl:grid-cols-[0.8fr_1.2fr]"><div className="rounded-2xl border border-white/8 bg-black/10 p-5"><div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">Selected workflow</div><div className="mt-2 text-lg font-semibold">Idea {selected.number}: {selected.title}</div><p className="mt-2 text-sm text-[var(--muted)]">{selected.description}</p><select className="input mt-5" value={selected.code} onChange={(e) => selectTemplate(templates.find((item) => item.code === e.target.value) || templates[0])}>{templates.map((item) => <option key={item.code} value={item.code}>{item.number}. {item.title}</option>)}</select></div><HubForm form={form} setForm={setForm} busy={busy} onSubmit={createItem} /></div>}

      {tab === 'planner' && <div className="mt-6 space-y-5"><div className="grid gap-5 lg:grid-cols-2"><section className="rounded-2xl border border-white/8 bg-black/10 p-5"><div className="flex items-center gap-2 font-semibold"><Calculator size={18}/> Automatic housing plan</div><div className="mt-4 grid gap-3 sm:grid-cols-2"><SmallInput label="Target amount" value={planner.target} onChange={(v) => setPlanner({...planner,target:v})}/><SmallInput label="Current amount" value={planner.current} onChange={(v) => setPlanner({...planner,current:v})}/><SmallInput label="Monthly contribution" value={planner.monthly} onChange={(v) => setPlanner({...planner,monthly:v})}/><SmallInput label="Monthly income" value={planner.income} onChange={(v) => setPlanner({...planner,income:v})}/><SmallInput label="Monthly rent" value={planner.rent} onChange={(v) => setPlanner({...planner,rent:v})}/><SmallInput label="Target date" type="date" value={planner.target_date} onChange={(v) => setPlanner({...planner,target_date:v})}/></div><div className="mt-4 rounded-xl border border-white/8 p-4"><div className="text-sm text-[var(--muted)]">Funding gap</div><div className="text-xl font-semibold">{fmtMoney(gap)}</div><div className="mt-2 text-sm text-[var(--muted)]">Estimated completion: {months ? `${months} months` : 'Enter a monthly contribution'}</div></div><button className="action-btn-primary mt-4" onClick={savePlan} disabled={busy === 'plan'}>Save plan</button></section><section className="rounded-2xl border border-white/8 bg-black/10 p-5"><div className="flex items-center gap-2 font-semibold"><Search size={18}/> Smart housing matching</div><div className="mt-4 space-y-3"><SmallInput label="Location" type="text" value={matchForm.location} onChange={(v) => setMatchForm({...matchForm,location:v})}/><SmallInput label="Bedrooms" value={matchForm.bedrooms} onChange={(v) => setMatchForm({...matchForm,bedrooms:v})}/><SmallInput label="Monthly budget" value={matchForm.budget} onChange={(v) => setMatchForm({...matchForm,budget:v})}/></div><button className="action-btn-primary mt-4" onClick={searchMatches} disabled={busy === 'matches'}>Search connected inventory</button></section></div><MatchList matches={matches}/></div>}

      {tab === 'marketplace' && <div className="mt-6 space-y-5"><div className="grid gap-4 md:grid-cols-2"><QuickCreate template={templates[17]} icon={<Users size={20}/>} onClick={() => selectTemplate(templates[17])}/><QuickCreate template={templates[18]} icon={<Store size={20}/>} onClick={() => selectTemplate(templates[18])}/></div><ItemList items={items.filter((item) => ['contractor_network','community_housing_marketplace'].includes(item.template_code))} busy={busy} onStatus={updateStatus}/></div>}

      {tab === 'reports' && <div className="mt-6 space-y-5"><div className="grid gap-4 md:grid-cols-3"><button className="rounded-2xl border border-white/8 bg-black/10 p-5 text-left" onClick={() => saveSnapshot('combined_financial_dashboard')}><BarChart3 size={20}/><div className="mt-3 font-semibold">Save dashboard snapshot</div></button><button className="rounded-2xl border border-white/8 bg-black/10 p-5 text-left" onClick={() => saveSnapshot('combined_reports')}><ShieldCheck size={20}/><div className="mt-3 font-semibold">Generate combined report</div></button><button className="rounded-2xl border border-white/8 bg-black/10 p-5 text-left" onClick={exportCsv}><Download size={20}/><div className="mt-3 font-semibold">Export CSV</div></button></div><div className="rounded-2xl border border-white/8 bg-black/10 p-5"><div className="font-semibold">Activity and evidence</div><div className="mt-3 space-y-2">{events.slice(0,20).map((event) => <div key={event.id} className="flex justify-between gap-4 border-b border-white/5 py-2 text-sm"><span>{String(event.event_type).replaceAll('_',' ')}</span><span className="text-[var(--muted)]">{new Date(event.created_at).toLocaleString()}</span></div>)}</div></div></div>}
    </section>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) { return <div className="rounded-2xl border border-white/8 bg-black/10 p-4"><div className="flex items-center gap-2 text-[var(--muted)]">{icon}<span className="text-xs uppercase tracking-[0.16em]">{label}</span></div><div className="mt-3 text-xl font-semibold">{value}</div></div>; }
function QuickCreate({ template, icon, onClick }: { template: Template; icon: React.ReactNode; onClick: () => void }) { return <button onClick={onClick} className="rounded-2xl border border-white/8 bg-black/10 p-5 text-left"><div className="text-[var(--accent-1)]">{icon}</div><div className="mt-3 font-semibold">{template.title}</div><div className="mt-2 text-sm text-[var(--muted)]">{template.description}</div></button>; }
function SmallInput({ label, value, onChange, type = 'number' }: { label: string; value: string; onChange: (v:string)=>void; type?: string }) { return <label className="block"><span className="text-xs text-[var(--muted)]">{label}</span><input className="input mt-1" type={type} value={value} onChange={(e)=>onChange(e.target.value)}/></label>; }
function HubForm({ form, setForm, busy, onSubmit }: any) { const field=(key:string,value:string)=>setForm((old:any)=>({...old,[key]:value})); return <section className="rounded-2xl border border-white/8 bg-black/10 p-5"><div className="grid gap-3 sm:grid-cols-2"><SmallInput label="Title" type="text" value={form.title} onChange={(v)=>field('title',v)}/><SmallInput label="Target date" type="date" value={form.target_date} onChange={(v)=>field('target_date',v)}/><SmallInput label="Target amount" value={form.amount_target} onChange={(v)=>field('amount_target',v)}/><SmallInput label="Current amount" value={form.amount_current} onChange={(v)=>field('amount_current',v)}/><SmallInput label="Monthly contribution/rent" value={form.monthly_contribution} onChange={(v)=>field('monthly_contribution',v)}/><SmallInput label="Location" type="text" value={form.location} onChange={(v)=>field('location',v)}/><SmallInput label="Audience or organization" type="text" value={form.audience} onChange={(v)=>field('audience',v)}/><SmallInput label="Bedrooms" value={form.bedrooms} onChange={(v)=>field('bedrooms',v)}/><SmallInput label="Provider category" type="text" value={form.provider_category} onChange={(v)=>field('provider_category',v)}/><SmallInput label="Contact" type="text" value={form.contact} onChange={(v)=>field('contact',v)}/><SmallInput label="Pricing/revenue model" type="text" value={form.pricing_model} onChange={(v)=>field('pricing_model',v)}/><SmallInput label="Monthly income" value={form.monthly_income} onChange={(v)=>field('monthly_income',v)}/></div><label className="mt-3 block"><span className="text-xs text-[var(--muted)]">Description and rules</span><textarea className="input mt-1 min-h-[90px]" value={form.description} onChange={(e)=>field('description',e.target.value)}/></label><button className="action-btn-primary mt-4" onClick={onSubmit} disabled={busy === 'create'}>{busy === 'create' ? <LoaderCircle className="animate-spin" size={16}/> : <Plus size={16}/>} Create and share workflow</button></section>; }
function ItemList({ items, busy, onStatus }: { items: HubItem[]; busy: string | null; onStatus: (item:HubItem,status:string)=>void }) { return <div className="space-y-3">{items.length ? items.map((item) => { const progress = item.amount_target > 0 ? Math.min(100, Math.round(Number(item.amount_current || 0) / Number(item.amount_target) * 100)) : 0; return <div key={item.id} className="rounded-2xl border border-white/8 bg-black/10 p-4"><div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"><div><div className="text-xs text-[var(--accent-1)]">Idea {templates.find((t)=>t.code===item.template_code)?.number || '—'} · {item.direction}</div><div className="mt-1 font-semibold">{item.title}</div><div className="mt-1 text-sm text-[var(--muted)]">{item.description}</div></div><select className="input max-w-[160px]" value={item.status} disabled={busy === `status-${item.id}`} onChange={(e)=>onStatus(item,e.target.value)}>{['draft','pending','active','approved','rejected','paused','completed','cancelled'].map((status)=><option key={status}>{status}</option>)}</select></div>{item.amount_target > 0 && <div className="mt-4"><div className="flex justify-between text-xs text-[var(--muted)]"><span>{fmtMoney(item.amount_current,item.currency)}</span><span>{fmtMoney(item.amount_target,item.currency)} · {progress}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full bg-[var(--accent-1)]" style={{width:`${progress}%`}} /></div></div>}</div>; }) : <div className="rounded-2xl border border-dashed border-white/10 p-7 text-center text-sm text-[var(--muted)]">No connected-housing workflows yet.</div>}</div>; }
function MatchList({ matches }: { matches:any[] }) { return <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{matches.map((match)=><div key={`${match.source}-${match.id}`} className="rounded-2xl border border-white/8 bg-black/10 p-4"><div className="text-xs uppercase tracking-[0.15em] text-[var(--accent-1)]">{String(match.source).replaceAll('_',' ')}</div><div className="mt-2 font-semibold">{match.title}</div><div className="mt-2 text-sm text-[var(--muted)]">{match.description}</div><div className="mt-3 text-sm">{Number(match.amount_target)>0 ? fmtMoney(match.amount_target,match.currency) : match.metadata?.pricing_note || 'Price on request'}</div></div>)}</div>; }
