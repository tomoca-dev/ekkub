import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Download,
  FolderPlus,
  Gavel,
  LayoutDashboard,
  Link2,
  LoaderCircle,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { cn } from './lib/utils';
import IntegrationPanel from './components/IntegrationPanel';

declare global {
  interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  }
}

type Theme = 'fintech' | 'gold' | 'neon';
type View = 'overview' | 'rotation' | 'members' | 'governance' | 'admin' | 'connections';
type AuthMode = 'signin' | 'signup';
type AuthMethod = 'email' | 'phone';

type DbGroup = {
  id: string;
  name: string;
  description: string | null;
  group_type: string;
  rotation_mode: string;
  contribution_amount: number | null;
  currency: string | null;
  frequency: string;
  start_date: string | null;
  max_members: number | null;
  owner_id: string;
  is_locked: boolean;
  created_at: string;
};

type DbMembership = {
  id: string;
  group_id: string;
  user_id: string;
  role: string;
  membership_status: string;
  joined_at: string | null;
};

type DbJoinRequest = {
  id: string;
  group_id: string;
  user_id: string;
  status: string;
  message: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type DbContribution = {
  id: string;
  group_id: string;
  user_id: string;
  due_date: string | null;
  amount: number;
  status: string;
  created_at: string;
};

type DbPayout = {
  id: string;
  group_id: string;
  user_id: string;
  sequence_number: number | null;
  scheduled_date: string | null;
  amount: number;
  bonus_amount: number;
  status: string;
  paid_at: string | null;
};

type DbBid = {
  id: string;
  group_id: string;
  user_id: string;
  amount: number;
  status: string;
  created_at: string;
};

type DbVote = {
  id: string;
  group_id: string;
  created_by: string;
  title: string;
  description: string | null;
  status: string;
  closes_at: string | null;
  outcome: string | null;
  created_at: string;
};

type DbBallot = {
  id: string;
  vote_id: string;
  user_id: string;
  choice: 'yes' | 'no' | 'abstain';
};

type DbDispute = {
  id: string;
  group_id: string;
  created_by: string;
  target_user_id: string | null;
  title: string;
  description: string | null;
  status: string;
  resolution_notes: string | null;
  resolved_at: string | null;
  created_at: string;
};

type DbNotification = {
  id: string;
  group_id: string | null;
  type: string;
  title: string;
  body: string | null;
  is_read: boolean;
  created_at: string;
};

type HealthRow = {
  group_id: string;
  group_name: string;
  total_members: number;
  approved_members: number;
  flagged_members: number;
  total_contributions: number;
  approved_contributions: number;
  late_contributions: number;
  missed_contributions: number;
  total_disputes: number;
  active_disputes: number;
  total_payouts: number;
  paid_payouts: number;
  payout_issues: number;
  payment_compliance_score: number;
  approval_rate: number;
  dispute_rate: number;
  risk_level: string;
};

type RuleRow = {
  grace_period_days: number;
  late_penalty_amount: number;
  approval_required: boolean;
  allow_bidding: boolean;
  allow_emergency_priority: boolean;
  visibility: string;
  payout_confirmation_required: boolean;
};

type Toast = { id: string; title: string; tone: 'success' | 'error' | 'info' };
type ChartPoint = { label: string; value: number };

const tabs: { key: View; label: string; icon: React.ReactNode }[] = [
  { key: 'overview', label: 'Overview', icon: <LayoutDashboard size={18} /> },
  { key: 'rotation', label: 'Rotation', icon: <Wallet size={18} /> },
  { key: 'members', label: 'Members', icon: <Users size={18} /> },
  { key: 'governance', label: 'Governance', icon: <Gavel size={18} /> },
  { key: 'admin', label: 'Admin', icon: <ShieldCheck size={18} /> },
  { key: 'connections', label: 'Vaultline', icon: <Link2 size={18} /> },
];

const initialGroupForm = {
  name: '',
  description: '',
  contribution_amount: '',
  max_members: '',
  frequency: 'monthly',
  group_type: 'community',
  rotation_mode: 'fixed',
};

const initialVoteForm = { title: '', description: '' };
const initialDisputeForm = { title: '', description: '' };


const fmtMoney = (value?: number | null, currency = 'ETB') =>
  value == null ? '—' : `${currency} ${new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(value)}`;
const pct = (value?: number | null) => (value == null ? '—' : `${Math.round(value)}%`);
const fmtDate = (value?: string | null) => (value ? new Date(value).toLocaleDateString() : '—');

const downloadCsv = (filename: string, rows: Record<string, unknown>[]) => {
  if (!rows.length) return false;
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((row) => headers.map((header) => escape(row[header])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
  return true;
};

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('bean-ekub-theme') as Theme) || 'fintech');
  const [view, setView] = useState<View>('overview');
  const [sessionUser, setSessionUser] = useState<any | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('bean-ekub-theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setSessionUser(null);
      setAuthReady(true);
      return;
    }

    let mounted = true;

    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          console.error('getUser error:', error);
          setSessionUser(null);
        } else {
          setSessionUser(data.user ?? null);
        }
        setAuthReady(true);
      })
      .catch((err) => {
        console.error('getUser crash:', err);
        if (!mounted) return;
        setSessionUser(null);
        setAuthReady(true);
      });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setSessionUser(session?.user ?? null);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const pushToast = useCallback((title: string, tone: Toast['tone']) => {
    const id = Math.random().toString(36).substring(2, 11);
    setToasts((prev) => [...prev, { id, title, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3200);
  }, []);

  if (!authReady) return <ShellLoader />;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[var(--bg)] text-[var(--text)] transition-colors duration-500">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            className={cn(
              'fixed right-6 top-6 z-[70] rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl',
              toast.tone === 'success' && 'border-emerald-400/40 bg-emerald-500/15',
              toast.tone === 'error' && 'border-rose-400/40 bg-rose-500/15',
              toast.tone === 'info' && 'border-sky-400/40 bg-sky-500/15',
            )}
          >
            <div className="flex items-center gap-3 text-sm font-medium">
              {toast.tone === 'success' ? <CheckCircle2 size={18} /> : toast.tone === 'error' ? <XCircle size={18} /> : <AlertCircle size={18} />}
              {toast.title}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {!sessionUser ? (
        <AuthScreen theme={theme} setTheme={setTheme} pushToast={pushToast} setSessionUser={setSessionUser} />
      ) : (
        <DashboardShell
          theme={theme}
          setTheme={setTheme}
          user={sessionUser}
          view={view}
          setView={setView}
          installPrompt={installPrompt}
          pushToast={pushToast}
        />
      )}
    </div>
  );
}

function AuthScreen({
  theme,
  setTheme,
  pushToast,
  setSessionUser,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  pushToast: (msg: string, tone: Toast['tone']) => void;
  setSessionUser: (user: any) => void;
}) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [method, setMethod] = useState<AuthMethod>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const upsertProfile = async (userId: string, name: string, phoneStr: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      full_name: name,
      phone: phoneStr,
    }, { onConflict: 'id' });
    if (error) {
      console.error('Error upserting profile:', error);
      pushToast(`Profile update failed: ${error.message}`, 'error');
    }
  };

  const handleSignup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return pushToast('Supabase is not configured.', 'error');
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) {
      setLoading(false);
      return pushToast(error.message, 'error');
    }
    if (data.user) {
      await upsertProfile(data.user.id, fullName || email, '');
    }
    setLoading(false);
    pushToast('Account created successfully.', 'success');
    setMode('signin');
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return pushToast('Supabase is not configured.', 'error');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) return pushToast(error.message, 'error');
    pushToast('Signed in successfully.', 'success');
  };

  const normalizePhone = (raw: string) => {
    let cleanPhone = raw.trim();
    if (!cleanPhone.startsWith('+')) {
      const digits = cleanPhone.replace(/[^0-9]/g, '');
      if (digits.length === 10 && digits.startsWith('0')) {
        cleanPhone = `+251${digits.substring(1)}`;
      } else if (digits.length === 9) {
        cleanPhone = `+251${digits}`;
      } else {
        cleanPhone = `+${digits}`;
      }
    }
    return cleanPhone;
  };

  const handlePhoneAuth = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return pushToast('Supabase is not configured.', 'error');
    if (!phone.trim()) return pushToast('Enter your phone number.', 'error');
    if (!password.trim() || password.length < 6) {
      return pushToast('Enter a password with at least 6 characters.', 'error');
    }

    setLoading(true);
    const cleanPhone = normalizePhone(phone);
    // Shadow Email technique: converts phone to a fake email for OTP-less auth
    const shadowEmail = `${cleanPhone.replace('+', '')}@ekub.com`;

    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email: shadowEmail,
        password,
        options: { 
          data: { 
            full_name: fullName || undefined,
            phone: cleanPhone 
          } 
        },
      });
      setLoading(false);
      if (error) {
        console.error('Phone sign up error:', error);
        return pushToast(error.message, 'error');
      }
      if (data.user) {
        await upsertProfile(data.user.id, fullName || cleanPhone, cleanPhone);
      }
      pushToast('Phone account created successfully.', 'success');
      setMode('signin');
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: shadowEmail,
      password,
    });
    setLoading(false);

    if (error) {
      console.error('Phone sign in error:', error);
      if (error.message.includes('Email logins are disabled')) {
        return pushToast('Login failed: Enable the "Email" provider in Supabase Dashboard.', 'error');
      }
      return pushToast(error.message, 'error');
    }

    if (data.user) {
      await upsertProfile(data.user.id, data.user.user_metadata?.full_name || cleanPhone, cleanPhone);
      setSessionUser(data.user);
    }

    pushToast('Signed in with phone successfully.', 'success');
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Premium Background Mesh */}
      <div className="bg-mesh" />
      <motion.div 
        className="mesh-orb bg-[var(--accent-1)]" 
        style={{ width: '40vw', height: '40vw', top: '-10%', left: '-5%' }}
      />
      <motion.div 
        className="mesh-orb bg-[var(--accent-2)]" 
        style={{ width: '35vw', height: '35vw', bottom: '-5%', right: '5%' }}
      />
      <motion.div 
        className="mesh-orb bg-[var(--accent-1)]" 
        style={{ width: '25vw', height: '25vw', top: '40%', right: '20%', opacity: 0.2 }}
      />

      <div className="relative z-10 grid min-h-screen w-full lg:grid-cols-[1fr_840px]">
        {/* Left Section: Branding & Features */}
        <section className="hidden flex-col justify-between p-12 lg:flex xl:p-24">
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-10"
          >
            <div className="relative group">
              <div className="absolute -inset-3 rounded-[54px] bg-gradient-to-tr from-[var(--accent-1)] to-[var(--accent-2)] opacity-30 blur-2xl group-hover:opacity-50 transition duration-500" />
              <img
                src="/logo-ekub.png"
                alt="Bean Ekub"
                className="relative h-56 w-56 rounded-[48px] border border-white/10 object-cover shadow-2xl transition-transform duration-500 group-hover:scale-105"
              />
            </div>
            <div>
              <div className="text-6xl font-bold tracking-tight">Bean Ekub</div>
              <div className="mt-3 flex items-center gap-3 text-base font-bold uppercase tracking-[0.5em] text-[var(--muted)]">
                <Sparkles size={18} className="text-[var(--accent-1)]" />
                Smart Rotation Circles
              </div>
            </div>
          </motion.div>

          <div className="max-w-3xl">
            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.8, ease: "easeOut" }}
              className="text-7xl font-bold leading-[1.05] tracking-tight xl:text-9xl"
            >
              Rotating finance, <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--accent-1)] to-[var(--accent-2)]">redesigned.</span>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.8 }}
              className="mt-12 text-2xl leading-relaxed text-[var(--muted)]"
            >
              Secure, transparent, and beautiful social savings. Join a circle today and grow your wealth with your community.
            </motion.p>
          </div>

          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            transition={{ delay: 0.5 }}
            className="text-base uppercase tracking-widest text-[var(--muted)]"
          >
            © 2026 Bean Ekub Dynamics • Premium Fintech Suite
          </motion.div>
        </section>

        {/* Right Section: Auth Form */}
        <section className="flex items-center justify-center p-8 md:p-16 lg:bg-white/[0.04] lg:backdrop-blur-md lg:border-l lg:border-white/5">
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-[760px]"
          >
            <div className="glass rounded-[56px] p-10 md:p-20 shadow-2xl relative overflow-hidden">
              {/* Decorative gradient flare */}
              <div className="absolute -top-24 -right-24 w-64 h-64 bg-[var(--accent-1)] opacity-10 blur-[100px] rounded-full" />
              
              <div className="mb-14 flex items-center justify-between relative z-10">
                <div>
                  <h2 className="text-5xl font-bold tracking-tight">
                    {mode === 'signin' ? 'Welcome' : 'Join Us'}
                  </h2>
                  <p className="mt-4 text-xl text-[var(--muted)]">
                    {mode === 'signin' ? 'Access your smart circle dashboard.' : 'Start your secure rotation journey today.'}
                  </p>
                </div>
                <ThemePicker theme={theme} setTheme={setTheme} compact />
              </div>

              {/* Mode & Method Switchers */}
              <div className="grid gap-6 mb-12 relative z-10">
                <div className="flex p-2 bg-black/30 rounded-[28px] border border-white/5">
                  {(['signin', 'signup'] as AuthMode[]).map((item) => (
                    <button
                      key={item}
                      onClick={() => { setMode(item); }}
                      className={cn(
                        'flex-1 py-4 text-lg font-bold rounded-[22px] transition-all duration-400',
                        mode === item ? 'bg-[var(--accent-1)] text-[#0d1117] shadow-xl' : 'text-[var(--muted)] hover:text-[var(--text)]'
                      )}
                    >
                      {item === 'signin' ? 'Sign In' : 'Sign Up'}
                    </button>
                  ))}
                </div>

                <div className="flex p-2 bg-black/30 rounded-[28px] border border-white/5">
                  {(['email', 'phone'] as AuthMethod[]).map((item) => (
                    <button
                      key={item}
                      onClick={() => { setMethod(item); }}
                      className={cn(
                        'flex-1 py-4 text-lg font-bold rounded-[22px] transition-all duration-400 flex items-center justify-center gap-3',
                        method === item ? 'bg-white/10 text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
                      )}
                    >
                      {item === 'phone' ? <Smartphone size={20} /> : null}
                      {item === 'phone' ? 'Phone Access' : 'Email Access'}
                    </button>
                  ))}
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={method + mode}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="relative z-10"
                >
                  <form 
                    className="space-y-8" 
                    onSubmit={method === 'email' ? (mode === 'signin' ? handleLogin : handleSignup) : handlePhoneAuth}
                  >
                    {mode === 'signup' && (
                      <div>
                        <label className="field-label text-sm font-bold uppercase tracking-widest mb-3 block opacity-70">Legal Name</label>
                        <input 
                          className="input text-xl py-5 px-8 rounded-3xl" 
                          placeholder="John Doe"
                          value={fullName} 
                          onChange={(e) => setFullName(e.target.value)} 
                          required 
                        />
                      </div>
                    )}

                    {method === 'email' ? (
                      <>
                        <div>
                          <label className="field-label text-sm font-bold uppercase tracking-widest mb-3 block opacity-70">Email Address</label>
                          <input 
                            className="input text-xl py-5 px-8 rounded-3xl" 
                            type="email" 
                            placeholder="name@example.com"
                            value={email} 
                            onChange={(e) => setEmail(e.target.value)} 
                            required 
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <label className="field-label text-sm font-bold uppercase tracking-widest block opacity-70">Security Password</label>
                            {mode === 'signin' && (
                              <button type="button" className="text-sm font-bold text-[var(--accent-1)] hover:underline uppercase tracking-tighter">
                                Recover
                              </button>
                            )}
                          </div>
                          <input 
                            className="input text-xl py-5 px-8 rounded-3xl" 
                            type="password" 
                            placeholder="••••••••"
                            value={password} 
                            onChange={(e) => setPassword(e.target.value)} 
                            required 
                            minLength={6} 
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label className="field-label text-sm font-bold uppercase tracking-widest mb-3 block opacity-70">Phone Number</label>
                          <div className="relative">
                            <input
                              className="input text-xl py-5 pl-16 pr-8 rounded-3xl"
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="+251..."
                              required
                            />
                            <Smartphone size={24} className="absolute left-6 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                          </div>
                        </div>
                        <div>
                          <label className="field-label text-sm font-bold uppercase tracking-widest mb-3 block opacity-70">Phone Password</label>
                          <input
                            className="input text-xl py-5 px-8 rounded-3xl"
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={6}
                          />
                        </div>
                        <p className="text-sm text-[var(--muted)]">
                          This system uses secure phone + password authentication. No SMS OTP is required for login.
                        </p>
                      </>
                    )}

                    <motion.button 
                      whileHover={{ scale: 1.01, y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      className="action-btn-primary w-full h-20 mt-10 text-xl font-bold rounded-3xl shadow-[0_20px_50px_rgba(88,166,255,0.3)]" 
                      disabled={loading}
                    >
                      {loading ? <LoaderCircle className="animate-spin mr-3" size={24} /> : null}
                      <span className="flex-1 text-center">
                        {method === 'phone' ? (mode === 'signin' ? 'Enter with Phone' : 'Create Phone Account') : (mode === 'signin' ? 'Enter Dashboard' : 'Create Secure Profile')}
                      </span>
                      <ChevronRight size={24} />
                    </motion.button>
                  </form>
                </motion.div>
              </AnimatePresence>

              <div className="mt-12 flex items-center justify-center gap-6 relative z-10 bg-white/5 py-4 rounded-3xl border border-white/5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={22} className="text-emerald-400" />
                  <span className="text-sm font-bold uppercase tracking-widest opacity-60">AES-256 Encrypted</span>
                </div>
                <div className="w-px h-6 bg-white/10" />
                <div className="flex items-center gap-2.5">
                  <Gavel size={22} className="text-amber-400" />
                  <span className="text-sm font-bold uppercase tracking-widest opacity-60">FCA Regulated</span>
                </div>
              </div>
            </div>
            
            <div className="mt-10 text-center opacity-40 text-sm uppercase tracking-widest font-bold">
              Secure Cloud Infrastructure • Bean Ekub Dynamics v2.0
            </div>
          </motion.div>
        </section>
      </div>
    </div>
  );
}

function DashboardShell({
  theme,
  setTheme,
  user,
  view,
  setView,
  installPrompt,
  pushToast,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  user: any;
  view: View;
  setView: (view: View) => void;
  installPrompt: BeforeInstallPromptEvent | null;
  pushToast: (msg: string, tone: Toast['tone']) => void;
}) {
  const [groups, setGroups] = useState<DbGroup[]>([]);
  const [memberships, setMemberships] = useState<DbMembership[]>([]);
  const [joinRequests, setJoinRequests] = useState<DbJoinRequest[]>([]);
  const [notifications, setNotifications] = useState<DbNotification[]>([]);
  const [contributions, setContributions] = useState<DbContribution[]>([]);
  const [payouts, setPayouts] = useState<DbPayout[]>([]);
  const [bids, setBids] = useState<DbBid[]>([]);
  const [votes, setVotes] = useState<DbVote[]>([]);
  const [ballots, setBallots] = useState<DbBallot[]>([]);
  const [disputes, setDisputes] = useState<DbDispute[]>([]);
  const [health, setHealth] = useState<HealthRow | null>(null);
  const [rules, setRules] = useState<RuleRow | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshToken, setRefreshToken] = useState(0);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [showVote, setShowVote] = useState(false);
  const [showDispute, setShowDispute] = useState(false);
  const [groupForm, setGroupForm] = useState(initialGroupForm);
  const [joinCode, setJoinCode] = useState('');
  const [joinMessage, setJoinMessage] = useState('');
  const [voteForm, setVoteForm] = useState(initialVoteForm);
  const [disputeForm, setDisputeForm] = useState(initialDisputeForm);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;

    const loadBase = async () => {
      setLoading(true);

      const [{ data: groupsData, error: groupsError }, { data: notifs }] = await Promise.all([
        supabase.from('groups').select('*').order('created_at', { ascending: false }),
        supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(12),
      ]);

      if (groupsError) pushToast(groupsError.message, 'error');

      setGroups((groupsData as DbGroup[]) || []);
      setNotifications((notifs as DbNotification[]) || []);
      setSelectedGroupId((prev) => prev || (groupsData as DbGroup[] | null)?.[0]?.id || null);
      setLoading(false);
    };

    loadBase();
  }, [user.id, refreshToken, pushToast]);

  useEffect(() => {
    if (!supabase || !selectedGroupId) return;

    const loadGroup = async () => {
      const [m, jr, c, p, bidRows, v, b, d, h, r] = await Promise.all([
        supabase.from('group_memberships').select('*').eq('group_id', selectedGroupId),
        supabase.from('join_requests').select('*').eq('group_id', selectedGroupId).order('created_at', { ascending: false }),
        supabase.from('contributions').select('*').eq('group_id', selectedGroupId).order('created_at', { ascending: false }),
        supabase.from('payouts').select('*').eq('group_id', selectedGroupId).order('scheduled_date', { ascending: true }),
        supabase.from('bids').select('*').eq('group_id', selectedGroupId).order('amount', { ascending: false }),
        supabase.from('votes').select('*').eq('group_id', selectedGroupId).order('created_at', { ascending: false }),
        supabase.from('vote_ballots').select('*'),
        supabase.from('disputes').select('*').eq('group_id', selectedGroupId).order('created_at', { ascending: false }),
        supabase.from('group_health_view').select('*').eq('group_id', selectedGroupId).maybeSingle(),
        supabase.from('group_rules').select('*').eq('group_id', selectedGroupId).maybeSingle(),
      ]);

      setMemberships((m.data as DbMembership[]) || []);
      setJoinRequests((jr.data as DbJoinRequest[]) || []);
      setContributions((c.data as DbContribution[]) || []);
      setPayouts((p.data as DbPayout[]) || []);
      setBids((bidRows.data as DbBid[]) || []);
      setVotes((v.data as DbVote[]) || []);
      setBallots((b.data as DbBallot[]) || []);
      setDisputes((d.data as DbDispute[]) || []);
      setHealth((h.data as HealthRow) || null);
      setRules((r.data as RuleRow) || null);
    };

    loadGroup();
  }, [selectedGroupId, refreshToken]);

  useEffect(() => {
    if (!supabase || !selectedGroupId) return;
    const channel = supabase
      .channel(`bean-ekub-${selectedGroupId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_memberships', filter: `group_id=eq.${selectedGroupId}` }, () => setRefreshToken((v) => v + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contributions', filter: `group_id=eq.${selectedGroupId}` }, () => setRefreshToken((v) => v + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payouts', filter: `group_id=eq.${selectedGroupId}` }, () => setRefreshToken((v) => v + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'votes', filter: `group_id=eq.${selectedGroupId}` }, () => setRefreshToken((v) => v + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'disputes', filter: `group_id=eq.${selectedGroupId}` }, () => setRefreshToken((v) => v + 1))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [selectedGroupId]);

  const selectedGroup = groups.find((item) => item.id === selectedGroupId) || null;
  const myMembership = memberships.find((item) => item.user_id === user.id) || null;
  const isAdmin = myMembership ? ['owner', 'admin', 'treasurer'].includes(myMembership.role) : false;
  const isOwner = myMembership?.role === 'owner';
  const pendingApprovals = joinRequests.filter((item) => item.status === 'pending');
  const myPayout = payouts.find((item) => item.user_id === user.id && ['scheduled', 'eligible', 'processing'].includes(item.status));
  const myContribution = contributions.find((item) => item.user_id === user.id);
  const myNotifications = notifications.slice(0, 6);

  const chartData = useMemo<ChartPoint[]>(() => {
    const map = new Map<string, number>();
    contributions.slice(0, 8).reverse().forEach((item) => {
      const label = item.due_date
        ? new Date(item.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        : new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      map.set(label, (map.get(label) || 0) + item.amount);
    });
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [contributions]);

  const reputationScore = useMemo(() => {
    if (!contributions.length) return null;
    const approved = contributions.filter((item) => item.status === 'approved').length;
    const late = contributions.filter((item) => item.status === 'late').length;
    const missed = contributions.filter((item) => item.status === 'missed').length;
    return Math.max(0, Math.min(100, Math.round((approved / contributions.length) * 100 - late * 4 - missed * 12)));
  }, [contributions]);

  const filteredGroups = useMemo(() => {
    if (!search.trim()) return groups;
    const term = search.toLowerCase();
    return groups.filter((item) => item.name.toLowerCase().includes(term) || item.group_type.toLowerCase().includes(term));
  }, [groups, search]);

  const createGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return pushToast('Supabase is not configured.', 'error');
    setBusy('create-group');
    const { data: group, error } = await supabase.rpc('create_group_with_owner', {
      _name: groupForm.name,
      _description: groupForm.description || null,
      _group_type: groupForm.group_type,
      _rotation_mode: groupForm.rotation_mode,
      _contribution_amount: Number(groupForm.contribution_amount),
      _currency: 'ETB',
      _frequency: groupForm.frequency,
      _max_members: groupForm.max_members ? Number(groupForm.max_members) : null,
    });
    setBusy(null);
    if (error || !group) return pushToast(error?.message || 'Unable to create group.', 'error');
    const created = group as DbGroup;
    setGroups((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    setSelectedGroupId(created.id);
    setShowCreate(false);
    setGroupForm(initialGroupForm);
    setRefreshToken((value) => value + 1);
    pushToast('Group created successfully.', 'success');
  };

  const requestJoin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return pushToast('Supabase is not configured.', 'error');

    setBusy('join-group');
    const target = groups.find((item) => item.id === joinCode.trim());
    if (!target) {
      setBusy(null);
      return pushToast('Use a valid group ID from the groups list.', 'error');
    }

    const { error } = await supabase.from('join_requests').insert({
      group_id: target.id,
      user_id: user.id,
      status: 'pending',
      message: joinMessage || null,
    });

    setBusy(null);
    if (error) return pushToast(error.message, 'error');

    setShowJoin(false);
    setJoinCode('');
    setJoinMessage('');
    setRefreshToken((value) => value + 1);
    pushToast('Join request sent for approval.', 'success');
  };

  const handleJoinDecision = async (request: DbJoinRequest, status: 'approved' | 'denied' | 'blocked') => {
    if (!supabase) return;
    setBusy(request.id);

    const { error } = await supabase
      .from('join_requests')
      .update({
        status,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', request.id);

    if (!error && status === 'approved') {
      await supabase.from('group_memberships').upsert(
        {
          group_id: request.group_id,
          user_id: request.user_id,
          role: 'member',
          membership_status: 'approved',
          joined_at: new Date().toISOString(),
        },
        { onConflict: 'group_id,user_id' },
      );

      await supabase.from('notifications').insert({
        user_id: request.user_id,
        group_id: request.group_id,
        type: 'approval',
        title: 'Join request approved',
        body: 'You can now access the group dashboard.',
      });
    }

    setBusy(null);
    if (error) return pushToast(error.message, 'error');

    setRefreshToken((value) => value + 1);
    pushToast(`Request ${status}.`, 'success');
  };

  const castVote = async (voteId: string, choice: 'yes' | 'no' | 'abstain') => {
    if (!supabase) return;
    setBusy(voteId);

    const { error } = await supabase.from('vote_ballots').upsert(
      { vote_id: voteId, user_id: user.id, choice },
      { onConflict: 'vote_id,user_id' },
    );

    setBusy(null);
    if (error) return pushToast(error.message, 'error');

    setRefreshToken((value) => value + 1);
    pushToast('Vote recorded.', 'success');
  };

  const createVote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !selectedGroupId) return;

    setBusy('create-vote');
    const { error } = await supabase.from('votes').insert({
      group_id: selectedGroupId,
      created_by: user.id,
      title: voteForm.title,
      description: voteForm.description,
      status: 'open',
    });

    setBusy(null);
    if (error) return pushToast(error.message, 'error');

    setVoteForm(initialVoteForm);
    setShowVote(false);
    setRefreshToken((value) => value + 1);
    pushToast('Vote created.', 'success');
  };

  const createDispute = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !selectedGroupId) return;

    setBusy('create-dispute');
    const { error } = await supabase.from('disputes').insert({
      group_id: selectedGroupId,
      created_by: user.id,
      title: disputeForm.title,
      description: disputeForm.description,
      status: 'open',
    });

    setBusy(null);
    if (error) return pushToast(error.message, 'error');

    setDisputeForm(initialDisputeForm);
    setShowDispute(false);
    setRefreshToken((value) => value + 1);
    pushToast('Dispute created.', 'success');
  };

  const generateContributionCycle = async () => {
    if (!supabase || !selectedGroupId) return;
    setBusy('generate-contributions');
    const { error } = await supabase.rpc('generate_contribution_cycle', { _group_id: selectedGroupId, _due_date: null });
    setBusy(null);
    if (error) return pushToast(error.message, 'error');
    setRefreshToken((v) => v + 1);
    pushToast('Contribution cycle generated for all approved members.', 'success');
  };

  const submitMyContribution = async () => {
    if (!supabase || !myContribution) return pushToast('No contribution is currently due.', 'info');
    const reference = window.prompt('Enter payment reference (optional):') || null;
    setBusy(`submit-${myContribution.id}`);
    const { error } = await supabase.rpc('submit_contribution', { _contribution_id: myContribution.id, _reference: reference, _proof_url: null });
    setBusy(null);
    if (error) return pushToast(error.message, 'error');
    setRefreshToken((v) => v + 1);
    pushToast('Contribution submitted for review.', 'success');
  };

  const reviewContribution = async (id: string, decision: 'approved' | 'rejected') => {
    if (!supabase) return;
    const note = window.prompt(`Optional review note for ${decision}:`) || null;
    setBusy(`review-${id}`);
    const { error } = await supabase.rpc('review_contribution', { _contribution_id: id, _decision: decision, _note: note });
    setBusy(null);
    if (error) return pushToast(error.message, 'error');
    setRefreshToken((v) => v + 1);
    pushToast(`Contribution ${decision}.`, 'success');
  };

  const generateRotation = async () => {
    if (!supabase || !selectedGroupId) return;
    setBusy('generate-rotation');
    const { error } = await supabase.rpc('generate_rotation_cycle', { _group_id: selectedGroupId, _lock: true });
    setBusy(null);
    if (error) return pushToast(error.message, 'error');
    setRefreshToken((v) => v + 1);
    pushToast('Rotation queue generated and locked in Supabase.', 'success');
  };

  const placeBid = async (amount: number) => {
    if (!supabase || !selectedGroupId || amount <= 0) return pushToast('Enter a valid bid amount.', 'error');
    const { error } = await supabase.from('bids').upsert({ group_id: selectedGroupId, user_id: user.id, amount, status: 'active' }, { onConflict: 'group_id,user_id' });
    if (error) return pushToast(error.message, 'error');
    setRefreshToken((v) => v + 1);
    pushToast('Bid submitted.', 'success');
  };

  const submitEmergencyRequest = async (reason: string, score: number) => {
    if (!supabase || !selectedGroupId || !reason.trim()) return pushToast('Describe the emergency request.', 'error');
    const { error } = await supabase.from('emergency_requests').insert({ group_id: selectedGroupId, user_id: user.id, reason, priority_score: Math.max(1, Math.min(100, score)), status: 'pending' });
    if (error) return pushToast(error.message, 'error');
    pushToast('Emergency request submitted for admin review.', 'success');
  };

  const markNotificationsRead = async () => {
    if (!supabase) return;
    const { error } = await supabase.rpc('mark_notifications_read', { _group_id: selectedGroupId });
    if (error) return pushToast(error.message, 'error');
    setRefreshToken((v) => v + 1);
    pushToast('Notifications marked as read.', 'success');
  };

  const exportGroupData = () => {
    const rows = [
      ...contributions.map((x) => ({ record_type: 'contribution', ...x })),
      ...payouts.map((x) => ({ record_type: 'payout', ...x })),
      ...memberships.map((x) => ({ record_type: 'membership', ...x })),
    ];
    if (!downloadCsv(`${selectedGroup?.name || 'bean-ekub'}-report.csv`, rows)) pushToast('No records available to export.', 'info');
    else pushToast('CSV report downloaded.', 'success');
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    pushToast('Signed out.', 'info');
  };

  const handleInstall = async () => {
    if (!installPrompt) return pushToast('Open the app in Chrome or Edge to install it.', 'info');
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    pushToast(choice.outcome === 'accepted' ? 'App installed.' : 'Install dismissed.', choice.outcome === 'accepted' ? 'success' : 'info');
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden">
      <div className="grid min-h-screen w-full grid-cols-1 gap-0 xl:grid-cols-[auto_minmax(0,1fr)_auto]">
        <motion.aside
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass panel-tone order-1 ml-4 mt-4 mb-4 flex h-auto flex-col rounded-[30px] p-5 xl:sticky xl:top-4 xl:h-[calc(100vh-2rem)]"
        >
          <div className="flex items-center gap-3 border-b border-white/8 pb-4">
            <img src="/logo-ekub.png" alt="Bean Ekub" className="h-14 w-14 rounded-2xl border border-white/10 object-cover" />
            <div>
              <div className="text-xl font-semibold tracking-tight">Bean Ekub</div>
              <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Smart Rotation</p>
            </div>
          </div>

          <div className="mt-5 rounded-[24px] border border-white/8 bg-[var(--card-2)] p-4">
            <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Theme studio</div>
            <ThemePicker theme={theme} setTheme={setTheme} />
          </div>

          <nav className="mt-5 space-y-2">
            {tabs.map((tab, index) => (
              <motion.button
                key={tab.key}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 + index * 0.03 }}
                onClick={() => setView(tab.key)}
                className={cn('side-btn', view === tab.key && 'side-btn-active')}
              >
                <span className="icon-wrap">{tab.icon}</span>
                <span>{tab.label}</span>
                <ChevronRight size={16} className="ml-auto opacity-60" />
              </motion.button>
            ))}
          </nav>

          <div className="mt-auto space-y-3 pt-5">
            <div className="rounded-[24px] border border-white/8 bg-[var(--card-2)] p-4">
              <div className="text-sm text-[var(--muted)]">Profile strength</div>
              <div className="mt-2 text-3xl font-semibold">{reputationScore == null ? '—' : `${reputationScore}%`}</div>
              <div className="mt-2 text-sm text-[var(--muted)]">Based on contribution punctuality and participation.</div>
            </div>
            <button className="action-btn-secondary w-full" onClick={signOut}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </motion.aside>

        <main className="order-2 min-w-0 px-4 py-4">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass panel-tone min-h-full rounded-[36px] p-6 md:p-7 xl:p-8 2xl:p-9"
          >
            <header className="grid gap-4 border-b border-white/8 pb-5 xl:grid-cols-[1.15fr_1fr]">
              <div>
                <div className="text-xs uppercase tracking-[0.35em] text-[var(--muted)]">
                  {view === 'connections'
                    ? 'Optional account bridge'
                    : selectedGroup
                      ? `${selectedGroup.group_type} • ${selectedGroup.rotation_mode} • ${selectedGroup.frequency}`
                      : 'No group selected'}
                </div>
                <div className="mt-2">
                  <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
                    {view === 'connections' ? 'Connected Services' : selectedGroup?.name || 'Bean Ekub Workspace'}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm text-[var(--muted)]">
                    {view === 'connections'
                      ? 'Connect a Vaultline account only when needed. Both products keep separate accounts, databases, permissions, and day-to-day operation.'
                      : 'Real-data-first member operations with approvals, governance, disputes, health scoring, notifications, and installable PWA support.'}
                  </p>
                </div>
              </div>

              {view === 'connections' ? (
                <div className="flex flex-col justify-center gap-2 rounded-[24px] border border-white/8 bg-[var(--card-2)] p-5 xl:items-end">
                  <div className="text-xs uppercase tracking-[0.28em] text-[var(--muted)]">Independent by default</div>
                  <div className="max-w-lg text-sm text-[var(--muted)] xl:text-right">Only user-approved totals, dates, and requests pass through the bridge. No group or property database is merged.</div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 xl:items-end">
                  <div className="relative w-full max-w-[560px]">
                    <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]" size={18} />
                    <input
                      className="input pl-12"
                      placeholder="Search groups, actions, members"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button className="action-btn-secondary" onClick={() => setShowJoin(true)}>
                      <UserPlus size={16} /> Request to join
                    </button>
                    <button className="action-btn-primary" onClick={() => setShowCreate(true)}>
                      <Plus size={16} /> Create group
                    </button>
                    <button className="action-btn-secondary" onClick={() => setRefreshToken((value) => value + 1)}>
                      <Sparkles size={16} /> Refresh
                    </button>
                  </div>
                </div>
              )}
            </header>

            {loading ? (
              <ShellLoader compact />
            ) : view === 'connections' ? (
              <section className="mt-6">
                <IntegrationPanel />
              </section>
            ) : (
              <>
                <section className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
                  <MetricCard
                    label="Total pool"
                    value={
                      selectedGroup
                        ? fmtMoney(
                            (selectedGroup.contribution_amount || 0) * (health?.approved_members || 0),
                            selectedGroup.currency || 'ETB'
                          )
                        : '—'
                    }
                    note={`${health?.approved_members ?? 0} approved members`}
                    accent="wallet"
                  />
                  <MetricCard
                    label="My expected payout"
                    value={myPayout ? fmtMoney(myPayout.amount + myPayout.bonus_amount, selectedGroup?.currency || 'ETB') : '—'}
                    note={myPayout?.status || 'No payout queued'}
                    accent="payout"
                  />
                  <MetricCard
                    label="Group health"
                    value={health ? pct(health.payment_compliance_score) : '—'}
                    note={health ? `${health.risk_level} risk` : 'No health data'}
                    accent="health"
                  />
                  <MetricCard
                    label="Pending approvals"
                    value={pendingApprovals.length ? String(pendingApprovals.length) : '—'}
                    note={isAdmin ? 'Admin queue' : 'Visible to admins'}
                    accent="approvals"
                  />
                  <MetricCard
                    label="Risk flags"
                    value={health && health.flagged_members > 0 ? String(health.flagged_members) : '—'}
                    note={health ? `${health.late_contributions} late or missed` : 'No risk data'}
                    accent="risk"
                  />
                </section>

                <section className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_0.85fr] 2xl:grid-cols-[1.75fr_0.8fr]">
                  <motion.div layout className="glass-sub rounded-[34px] p-6 md:p-7">
                    {view === 'overview' && (
                      <OverviewPanel
                        selectedGroup={selectedGroup}
                        chartData={chartData}
                        health={health}
                        rules={rules}
                        myPayout={myPayout}
                        myContribution={myContribution}
                        reputationScore={reputationScore}
                        handleInstall={handleInstall}
                        notifications={myNotifications}
                        submitMyContribution={submitMyContribution}
                        busy={busy}
                      />
                    )}
                    {view === 'rotation' && <RotationPanel memberships={memberships} payouts={payouts} bids={bids} disputes={disputes} userId={user.id} selectedGroup={selectedGroup} canAdmin={isAdmin} busy={busy} generateRotation={generateRotation} placeBid={placeBid} submitEmergencyRequest={submitEmergencyRequest} />}
                    {view === 'members' && <MembersPanel memberships={memberships} userId={user.id} />}
                    {view === 'governance' && (
                      <GovernancePanel
                        votes={votes}
                        ballots={ballots}
                        disputes={disputes}
                        userId={user.id}
                        createVote={() => setShowVote(true)}
                        createDispute={() => setShowDispute(true)}
                        castVote={castVote}
                        busy={busy}
                      />
                    )}
                    {view === 'admin' && (
                      <AdminPanel
                        canAdmin={isAdmin}
                        isOwner={isOwner}
                        pendingApprovals={pendingApprovals}
                        contributions={contributions}
                        payouts={payouts}
                        disputes={disputes}
                        busy={busy}
                        onDecision={handleJoinDecision}
                        generateContributionCycle={generateContributionCycle}
                        generateRotation={generateRotation}
                        reviewContribution={reviewContribution}
                        exportGroupData={exportGroupData}
                      />
                    )}
                  </motion.div>

                  {/* FIX: removed pr-4 from this container to eliminate right gap */}
                  <div className="grid min-w-0 gap-4 py-4">
                    <RightRailCard title="Groups" action={`${groups.length}`}>
                      {filteredGroups.length ? (
                        <div className="space-y-3">
                          {filteredGroups.map((group) => (
                            <button
                              key={group.id}
                              onClick={() => setSelectedGroupId(group.id)}
                              className={cn('group-tile w-full text-left', selectedGroupId === group.id && 'group-tile-active')}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <div className="font-medium">{group.name}</div>
                                  <div className="mt-1 text-xs text-[var(--muted)]">
                                    {group.group_type} • {group.rotation_mode}
                                  </div>
                                </div>
                                <div className="text-xs text-[var(--muted)]">{group.max_members ?? '—'}</div>
                              </div>
                              <div className="mt-3 text-[11px] uppercase tracking-[0.24em] text-[var(--muted)]">{group.id}</div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <EmptyState
                          title="No groups yet"
                          body="Create your first group to unlock the full workspace."
                          actionLabel="Create group"
                          onAction={() => setShowCreate(true)}
                        />
                      )}
                    </RightRailCard>

                    <RightRailCard title="Install app">
                      <button className="action-btn-primary w-full" onClick={handleInstall}>
                        <Download size={16} /> Install Bean Ekub
                      </button>
                      <p className="mt-3 text-sm text-[var(--muted)]">Fast launch, home-screen access, and offline shell support.</p>
                    </RightRailCard>

                    <RightRailCard title="Notifications" action={<button className="text-xs hover:text-[var(--text)]" onClick={markNotificationsRead}>Mark read ({notifications.filter((item) => !item.is_read).length})</button>}>
                      {myNotifications.length ? (
                        <div className="space-y-3">
                          {myNotifications.map((item) => (
                            <motion.div
                              key={item.id}
                              initial={{ opacity: 0, x: 12 }}
                              animate={{ opacity: 1, x: 0 }}
                              className="notice-card"
                            >
                              <div className="flex items-start gap-3">
                                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[var(--accent-1)]" />
                                <div>
                                  <div className="text-sm font-medium">{item.title}</div>
                                  <div className="mt-1 text-sm text-[var(--muted)]">{item.body || 'No additional details.'}</div>
                                  <div className="mt-2 text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">{fmtDate(item.created_at)}</div>
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      ) : (
                        <EmptyState
                          title="No notifications"
                          body="Alerts, approvals, votes, and payout reminders will appear here."
                        />
                      )}
                    </RightRailCard>
                  </div>
                </section>
              </>
            )}
          </motion.div>
        </main>

        <AnimatePresence>
          {showCreate && (
            <Modal title="Create a new group" onClose={() => setShowCreate(false)}>
              <form className="space-y-4" onSubmit={createGroup}>
                <Field label="Group name">
                  <input className="input" value={groupForm.name} onChange={(e) => setGroupForm((prev) => ({ ...prev, name: e.target.value }))} required />
                </Field>
                <Field label="Description">
                  <textarea className="input min-h-[110px]" value={groupForm.description} onChange={(e) => setGroupForm((prev) => ({ ...prev, description: e.target.value }))} />
                </Field>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Contribution amount">
                    <input className="input" type="number" min="1" value={groupForm.contribution_amount} onChange={(e) => setGroupForm((prev) => ({ ...prev, contribution_amount: e.target.value }))} required />
                  </Field>
                  <Field label="Max members">
                    <input className="input" type="number" min="1" value={groupForm.max_members} onChange={(e) => setGroupForm((prev) => ({ ...prev, max_members: e.target.value }))} />
                  </Field>
                  <Field label="Frequency">
                    <select className="input" value={groupForm.frequency} onChange={(e) => setGroupForm((prev) => ({ ...prev, frequency: e.target.value }))}>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </Field>
                  <Field label="Rotation mode">
                    <select className="input" value={groupForm.rotation_mode} onChange={(e) => setGroupForm((prev) => ({ ...prev, rotation_mode: e.target.value }))}>
                      <option value="fixed">Fixed</option>
                      <option value="random">Random</option>
                      <option value="bidding">Bidding</option>
                      <option value="emergency">Emergency</option>
                    </select>
                  </Field>
                  <Field label="Group type">
                    <select className="input" value={groupForm.group_type} onChange={(e) => setGroupForm((prev) => ({ ...prev, group_type: e.target.value }))}>
                      <option value="community">Community</option>
                      <option value="workplace">Workplace</option>
                      <option value="family">Family</option>
                      <option value="corporate">Corporate</option>
                    </select>
                  </Field>
                </div>
                <button className="action-btn-primary w-full" disabled={busy === 'create-group'}>
                  {busy === 'create-group' ? <LoaderCircle className="animate-spin" size={18} /> : <FolderPlus size={18} />}
                  Create group
                </button>
              </form>
            </Modal>
          )}

          {showJoin && (
            <Modal title="Request to join a group" onClose={() => setShowJoin(false)}>
              <form className="space-y-4" onSubmit={requestJoin}>
                <Field label="Group ID">
                  <input className="input" placeholder="Paste the group ID" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} required />
                </Field>
                <Field label="Message to admin">
                  <textarea
                    className="input min-h-[120px]"
                    value={joinMessage}
                    onChange={(e) => setJoinMessage(e.target.value)}
                    placeholder="Introduce yourself or explain why you should join."
                  />
                </Field>
                <button className="action-btn-primary w-full" disabled={busy === 'join-group'}>
                  {busy === 'join-group' ? <LoaderCircle className="animate-spin" size={18} /> : <UserPlus size={18} />}
                  Submit request
                </button>
              </form>
            </Modal>
          )}

          {showVote && (
            <Modal title="Open a new vote" onClose={() => setShowVote(false)}>
              <form className="space-y-4" onSubmit={createVote}>
                <Field label="Vote title">
                  <input className="input" value={voteForm.title} onChange={(e) => setVoteForm((prev) => ({ ...prev, title: e.target.value }))} required />
                </Field>
                <Field label="Description">
                  <textarea className="input min-h-[120px]" value={voteForm.description} onChange={(e) => setVoteForm((prev) => ({ ...prev, description: e.target.value }))} required />
                </Field>
                <button className="action-btn-primary w-full" disabled={busy === 'create-vote'}>
                  {busy === 'create-vote' ? <LoaderCircle className="animate-spin" size={18} /> : <Gavel size={18} />}
                  Create vote
                </button>
              </form>
            </Modal>
          )}

          {showDispute && (
            <Modal title="Open a dispute" onClose={() => setShowDispute(false)}>
              <form className="space-y-4" onSubmit={createDispute}>
                <Field label="Dispute title">
                  <input className="input" value={disputeForm.title} onChange={(e) => setDisputeForm((prev) => ({ ...prev, title: e.target.value }))} required />
                </Field>
                <Field label="Description">
                  <textarea className="input min-h-[120px]" value={disputeForm.description} onChange={(e) => setDisputeForm((prev) => ({ ...prev, description: e.target.value }))} required />
                </Field>
                <button className="action-btn-primary w-full" disabled={busy === 'create-dispute'}>
                  {busy === 'create-dispute' ? <LoaderCircle className="animate-spin" size={18} /> : <AlertCircle size={18} />}
                  Create dispute
                </button>
              </form>
            </Modal>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function OverviewPanel({
  selectedGroup,
  chartData,
  health,
  rules,
  myPayout,
  myContribution,
  reputationScore,
  handleInstall,
  notifications,
  submitMyContribution,
  busy,
}: any) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1.35fr_0.95fr] 2xl:grid-cols-[1.45fr_0.9fr]">
      <div className="grid gap-6">
        <Card title="Contribution momentum" badge={chartData.length ? 'Live' : 'No data'}>
          {chartData.length ? (
            <div className="h-[480px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="fillArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent-1)" stopOpacity={0.55} />
                      <stop offset="100%" stopColor="var(--accent-2)" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,.08)" vertical={false} />
                  <XAxis dataKey="label" stroke="rgba(255,255,255,.4)" tickLine={false} axisLine={false} />
                  <YAxis stroke="rgba(255,255,255,.4)" tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'rgba(10,12,20,.95)',
                      border: '1px solid rgba(255,255,255,.08)',
                      borderRadius: 16,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="var(--accent-1)"
                    strokeWidth={3}
                    fill="url(#fillArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No contribution activity yet"
              body="Approved contributions will generate a live chart here."
              compact
            />
          )}
        </Card>

        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Rules & protections">
            {rules ? (
              <div className="grid gap-4 text-sm text-[var(--muted)] md:grid-cols-2">
                <p>
                  Grace period: <span className="text-[var(--text)]">{rules.grace_period_days} days</span>
                </p>
                <p>
                  Penalty: <span className="text-[var(--text)]">{fmtMoney(rules.late_penalty_amount)}</span>
                </p>
                <p>
                  Visibility: <span className="text-[var(--text)]">{rules.visibility}</span>
                </p>
                <p>
                  Payout confirmation:{' '}
                  <span className="text-[var(--text)]">
                    {rules.payout_confirmation_required ? 'Required' : 'Not required'}
                  </span>
                </p>
              </div>
            ) : (
              <EmptyState
                title="No rules configured"
                body="Create a group to add constitution rules."
                compact
              />
            )}
          </Card>

          <Card title="Notifications snapshot">
            {notifications.length ? (
              <div className="space-y-3">
                {notifications.slice(0, 3).map((item: DbNotification) => (
                  <div key={item.id} className="rounded-[22px] border border-white/8 bg-white/4 p-5">
                    <div className="text-sm font-medium">{item.title}</div>
                    <div className="mt-1 text-sm text-[var(--muted)]">{item.body || 'No additional details.'}</div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="Quiet for now"
                body="New alerts, approvals, and votes will show up here."
                compact
              />
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-6">
        <Card title="Payout forecast" badge={selectedGroup?.frequency || '—'}>
          <div className="text-sm text-[var(--muted)]">
            Your most important numbers, always visible.
          </div>

          <motion.div
            initial={{ opacity: 0.7, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            className="mt-6 rounded-[34px] border border-white/8 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,.12),transparent_34%),linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,.01))] p-12"
          >
            <div className="text-6xl font-semibold tracking-tight xl:text-7xl 2xl:text-[5.5rem]">
              {myPayout
                ? fmtMoney(myPayout.amount + myPayout.bonus_amount, selectedGroup?.currency || 'ETB')
                : '—'}
            </div>
            <div className="mt-3 text-base text-[var(--muted)]">
              Projected payout for the active cycle
            </div>
          </motion.div>

          <div className="mt-5 grid gap-4 xl:grid-cols-3">
            <MiniStat
              label="Position"
              value={myPayout?.sequence_number ? `#${myPayout.sequence_number}` : '—'}
              note="Queue order"
            />
            <MiniStat
              label="Payment due"
              value={fmtDate(myContribution?.due_date)}
              note={myContribution?.status || 'No contribution'}
            />
            <MiniStat
              label="Status"
              value={myContribution?.status || '—'}
              note={myPayout?.status || 'No payout'}
            />
          </div>
        </Card>

        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Group health">
            {health ? (
              <div className="space-y-4">
                <RingMeter value={health.payment_compliance_score} />
                <div className="grid grid-cols-2 gap-4 text-sm text-[var(--muted)]">
                  <div>
                    Punctuality: <span className="text-[var(--text)]">{pct(health.payment_compliance_score)}</span>
                  </div>
                  <div>
                    Members: <span className="text-[var(--text)]">{health.approved_members}/{health.total_members}</span>
                  </div>
                  <div>
                    Disputes: <span className="text-[var(--text)]">{health.active_disputes}</span>
                  </div>
                  <div>
                    Risk: <span className="text-[var(--text)]">{health.risk_level}</span>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                title="No health score yet"
                body="Once your group has activity, health metrics will appear here."
                compact
              />
            )}
          </Card>

          <Card title="Reputation badge">
            <div className="text-6xl font-semibold tracking-tight">
              {reputationScore == null ? '—' : `${reputationScore}%`}
            </div>
            <div className="mt-3 text-sm leading-6 text-[var(--muted)]">
              Calculated from approved, late, and missed contributions.
            </div>
            <button className="action-btn-secondary mt-5 w-full" onClick={handleInstall}>
              <Download size={16} /> Install app
            </button>
          </Card>
        </div>
      </div>
    </div>
  );
}
function RotationPanel({
  memberships,
  payouts,
  bids,
  disputes,
  userId,
  selectedGroup,
  canAdmin,
  busy,
  generateRotation,
  placeBid,
  submitEmergencyRequest,
}: {
  memberships: DbMembership[];
  payouts: DbPayout[];
  bids: DbBid[];
  disputes: DbDispute[];
  userId: string;
  selectedGroup: DbGroup | null;
  canAdmin: boolean;
  busy: string | null;
  generateRotation: () => void;
  placeBid: (amount: number) => void;
  submitEmergencyRequest: (reason: string, score: number) => void;
}) {
  const [bidAmount, setBidAmount] = useState('');
  const [emergencyReason, setEmergencyReason] = useState('');
  const [emergencyScore, setEmergencyScore] = useState('50');
  const approvedMembers = memberships.filter((item) => item.membership_status === 'approved');

  const stableShuffle = (members: DbMembership[], seedText: string) => {
    return [...members].sort((a, b) => {
      const ah = [...(a.user_id + seedText)].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const bh = [...(b.user_id + seedText)].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      return ah - bh;
    });
  };

  const derivedQueue = useMemo(() => {
    if (payouts.length) {
      return [...payouts].sort((a, b) => (a.sequence_number || 9999) - (b.sequence_number || 9999));
    }

    if (!approvedMembers.length || !selectedGroup) return [];

    let orderedMembers = [...approvedMembers];

    if (selectedGroup.rotation_mode === 'random') {
      orderedMembers = stableShuffle(approvedMembers, selectedGroup.id);
    } else if (selectedGroup.rotation_mode === 'bidding') {
      const bestBidByUser = new Map<string, number>();
      bids
        .filter((bid) => bid.status === 'active' || bid.status === 'accepted')
        .forEach((bid) => {
          const prev = bestBidByUser.get(bid.user_id) ?? 0;
          if (bid.amount > prev) bestBidByUser.set(bid.user_id, bid.amount);
        });
      orderedMembers.sort((a, b) => {
        const bidA = bestBidByUser.get(a.user_id) ?? 0;
        const bidB = bestBidByUser.get(b.user_id) ?? 0;
        if (bidB !== bidA) return bidB - bidA;
        const ad = a.joined_at ? new Date(a.joined_at).getTime() : 0;
        const bd = b.joined_at ? new Date(b.joined_at).getTime() : 0;
        return ad - bd;
      });
    } else if (selectedGroup.rotation_mode === 'emergency') {
      const emergencyBoost = new Map<string, number>();
      disputes
        .filter((d) => d.status === 'open' || d.status === 'under_review')
        .forEach((d) => {
          const text = `${d.title || ''} ${d.description || ''}`.toLowerCase();
          const isEmergency = /(emergency|urgent|priority|medical|crisis)/.test(text);
          const candidate = d.target_user_id || d.created_by;
          if (candidate && isEmergency) {
            emergencyBoost.set(candidate, (emergencyBoost.get(candidate) ?? 0) + 1);
          }
        });
      orderedMembers.sort((a, b) => {
        const prA = emergencyBoost.get(a.user_id) ?? 0;
        const prB = emergencyBoost.get(b.user_id) ?? 0;
        if (prB !== prA) return prB - prA;
        const ad = a.joined_at ? new Date(a.joined_at).getTime() : 0;
        const bd = b.joined_at ? new Date(b.joined_at).getTime() : 0;
        return ad - bd;
      });
    } else {
      orderedMembers.sort((a, b) => {
        const ad = a.joined_at ? new Date(a.joined_at).getTime() : 0;
        const bd = b.joined_at ? new Date(b.joined_at).getTime() : 0;
        return ad - bd;
      });
    }

    return orderedMembers.map((member, index) => {
      const memberBid = bids.find((bid) => bid.user_id === member.user_id && (bid.status === 'active' || bid.status === 'accepted'));
      const memberEmergency = disputes.find((d) => (d.target_user_id === member.user_id || d.created_by === member.user_id) && (d.status === 'open' || d.status === 'under_review') && /(emergency|urgent|priority|medical|crisis)/i.test(`${d.title || ''} ${d.description || ''}`));
      return {
        id: `derived-${member.id}`,
        group_id: member.group_id,
        user_id: member.user_id,
        sequence_number: index + 1,
        scheduled_date: null,
        amount: selectedGroup.contribution_amount || 0,
        bonus_amount: memberBid?.amount || 0,
        status:
          selectedGroup.rotation_mode === 'bidding'
            ? memberBid ? 'bid-priority' : 'awaiting-bids'
            : selectedGroup.rotation_mode === 'emergency'
              ? memberEmergency ? 'emergency-priority' : 'standard-priority'
              : 'scheduled',
        paid_at: null,
      } as DbPayout;
    });
  }, [payouts, approvedMembers, selectedGroup, bids, disputes]);

  const queue = derivedQueue;
  const modeLabel = selectedGroup?.rotation_mode || 'fixed';

  return (
    <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
      <Card title="Rotation engine" badge={queue.length ? `${modeLabel} mode` : 'Empty'}>
        <div className="mb-5 grid gap-3 md:grid-cols-2">
          {canAdmin ? (
            <button className="action-btn-primary" onClick={generateRotation} disabled={busy === 'generate-rotation'}>
              {busy === 'generate-rotation' ? <LoaderCircle className="animate-spin" size={16} /> : <Sparkles size={16} />} Generate & lock queue
            </button>
          ) : null}
          {selectedGroup?.rotation_mode === 'bidding' ? (
            <div className="flex gap-2"><input className="input" type="number" min="1" placeholder="Bid amount" value={bidAmount} onChange={(e) => setBidAmount(e.target.value)} /><button className="action-btn-secondary" onClick={() => placeBid(Number(bidAmount))}>Bid</button></div>
          ) : null}
        </div>
        {selectedGroup?.rotation_mode === 'emergency' ? (
          <div className="mb-5 grid gap-2 rounded-[22px] border border-white/8 bg-white/4 p-4 md:grid-cols-[1fr_110px_auto]">
            <input className="input" placeholder="Emergency reason" value={emergencyReason} onChange={(e) => setEmergencyReason(e.target.value)} />
            <input className="input" type="number" min="1" max="100" value={emergencyScore} onChange={(e) => setEmergencyScore(e.target.value)} />
            <button className="action-btn-secondary" onClick={() => submitEmergencyRequest(emergencyReason, Number(emergencyScore))}>Request</button>
          </div>
        ) : null}
        {queue.length ? (
          <div className="space-y-3">
            {queue.map((item, index) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.03 }}
                className={cn(
                  'rounded-2xl border p-4',
                  item.user_id === userId ? 'border-[var(--accent-1)] bg-[var(--accent-soft)]' : 'border-white/8 bg-white/4',
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm uppercase tracking-[0.28em] text-[var(--muted)]">Sequence</div>
                    <div className="mt-1 text-2xl font-semibold">#{item.sequence_number ?? '—'}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-[var(--muted)]">Scheduled</div>
                    <div className="mt-1 font-medium">{fmtDate(item.scheduled_date)}</div>
                  </div>
                </div>
                <div className="mt-3 text-sm text-[var(--muted)]">{fmtMoney(item.amount + item.bonus_amount)} • {item.status}</div>
              </motion.div>
            ))}
          </div>
        ) : (
          <EmptyState title="No rotation entries" body="Approve members or create payouts to generate the queue." compact />
        )}
      </Card>

      <Card title="Member states">
        {memberships.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {memberships.map((item) => (
              <div key={item.id} className="rounded-[22px] border border-white/8 bg-white/4 p-5">
                <div className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{item.role}</div>
                <div className="mt-2 text-lg font-semibold">{item.user_id === userId ? 'You' : item.user_id.slice(0, 8)}</div>
                <div className="mt-1 text-sm text-[var(--muted)]">{item.membership_status}</div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No members yet" body="Approved memberships will appear here." compact />
        )}
      </Card>
    </div>
  );
}

function MembersPanel({ memberships, userId }: { memberships: DbMembership[]; userId: string }) {
  return (
    <Card title="Members and roles" badge={`${memberships.length || '—'}`}>
      {memberships.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {memberships.map((item) => (
            <motion.div
              whileHover={{ y: -2 }}
              key={item.id}
              className={cn(
                'rounded-2xl border p-4',
                item.user_id === userId ? 'border-[var(--accent-1)] bg-[var(--accent-soft)]' : 'border-white/8 bg-white/4',
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-medium">{item.user_id === userId ? 'You' : item.user_id.slice(0, 8)}</div>
                <span className="rounded-full border border-white/10 px-3 py-1 text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{item.role}</span>
              </div>
              <div className="mt-4 text-sm text-[var(--muted)]">Status: {item.membership_status}</div>
              <div className="mt-2 text-sm text-[var(--muted)]">Joined: {fmtDate(item.joined_at)}</div>
            </motion.div>
          ))}
        </div>
      ) : (
        <EmptyState title="No members" body="Owner and approved member records will populate this section." compact />
      )}
    </Card>
  );
}

function GovernancePanel({ votes, ballots, disputes, userId, createVote, createDispute, castVote, busy }: any) {
  const grouped = votes.map((vote: DbVote) => {
    const voteBallots = ballots.filter((item: DbBallot) => item.vote_id === vote.id);
    return {
      ...vote,
      yes: voteBallots.filter((item: DbBallot) => item.choice === 'yes').length,
      no: voteBallots.filter((item: DbBallot) => item.choice === 'no').length,
      abstain: voteBallots.filter((item: DbBallot) => item.choice === 'abstain').length,
      hasVoted: voteBallots.some((item: DbBallot) => item.user_id === userId),
    };
  });

  return (
    <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
      <Card title="Governance votes" action={<button className="action-btn-secondary" onClick={createVote}><Plus size={16} /> Open vote</button>}>
        {grouped.length ? (
          <div className="space-y-3">
            {grouped.map((vote) => (
              <div key={vote.id} className="rounded-[22px] border border-white/8 bg-white/4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold">{vote.title}</div>
                    <div className="mt-1 text-sm text-[var(--muted)]">{vote.description || 'No description'}</div>
                  </div>
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{vote.status}</span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <MiniStat label="Yes" value={String(vote.yes || '—')} note="support" />
                  <MiniStat label="No" value={String(vote.no || '—')} note="oppose" />
                  <MiniStat label="Abstain" value={String(vote.abstain || '—')} note="neutral" />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(['yes', 'no', 'abstain'] as const).map((choice) => (
                    <button key={choice} disabled={busy === vote.id} onClick={() => castVote(vote.id, choice)} className="action-btn-secondary capitalize">
                      {busy === vote.id ? <LoaderCircle className="animate-spin" size={16} /> : null}
                      {choice}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No active votes" body="Open a governance vote to collect member decisions here." compact />
        )}
      </Card>

      <Card title="Disputes" action={<button className="action-btn-secondary" onClick={createDispute}><AlertCircle size={16} /> New dispute</button>}>
        {disputes.length ? (
          <div className="space-y-3">
            {disputes.map((item: DbDispute) => (
              <div key={item.id} className="rounded-[22px] border border-white/8 bg-white/4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold">{item.title}</div>
                    <div className="mt-1 text-sm text-[var(--muted)]">{item.description || 'No description'}</div>
                  </div>
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{item.status}</span>
                </div>
                {item.resolution_notes ? <div className="mt-3 text-sm text-[var(--muted)]">Resolution: {item.resolution_notes}</div> : null}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No disputes" body="Incident reports and dispute workflows will show up here." compact />
        )}
      </Card>
    </div>
  );
}

function AdminPanel({ canAdmin, isOwner, pendingApprovals, contributions, payouts, disputes, busy, onDecision, generateContributionCycle, generateRotation, reviewContribution, exportGroupData }: any) {
  if (!canAdmin) {
    return <EmptyState title="Admin access required" body="You need owner, admin, or treasurer rights to access this panel." />;
  }

  const reviewable = contributions.filter((item: DbContribution) => ['submitted', 'under_review'].includes(item.status));
  const payoutQueue = payouts.filter((item: DbPayout) => ['scheduled', 'eligible', 'processing'].includes(item.status));

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
      <Card title="Pending approvals" badge={pendingApprovals.length ? String(pendingApprovals.length) : '—'}>
        {pendingApprovals.length ? (
          <div className="space-y-3">
            {pendingApprovals.map((request: DbJoinRequest) => (
              <div key={request.id} className="rounded-[22px] border border-white/8 bg-white/4 p-5">
                <div className="text-sm text-[var(--muted)]">{request.user_id.slice(0, 8)}</div>
                <div className="mt-2 text-sm">{request.message || 'No message provided.'}</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="action-btn-primary" disabled={busy === request.id} onClick={() => onDecision(request, 'approved')}>
                    Approve
                  </button>
                  <button className="action-btn-secondary" disabled={busy === request.id} onClick={() => onDecision(request, 'denied')}>
                    Deny
                  </button>
                  {isOwner ? (
                    <button className="action-btn-secondary" disabled={busy === request.id} onClick={() => onDecision(request, 'blocked')}>
                      Block
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No pending requests" body="Incoming join approvals will appear here." compact />
        )}
      </Card>

      <Card title="Command center">
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <button className="action-btn-primary" onClick={generateContributionCycle} disabled={busy === 'generate-contributions'}><Plus size={16} /> Generate contribution cycle</button>
          <button className="action-btn-secondary" onClick={generateRotation} disabled={busy === 'generate-rotation'}><Sparkles size={16} /> Generate rotation</button>
          <button className="action-btn-secondary sm:col-span-2" onClick={exportGroupData}><Download size={16} /> Export CSV report</button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <MiniStat label="To review" value={reviewable.length ? String(reviewable.length) : '—'} note="contributions" />
          <MiniStat label="Payout queue" value={payoutQueue.length ? String(payoutQueue.length) : '—'} note="scheduled" />
          <MiniStat label="Disputes" value={disputes.length ? String(disputes.length) : '—'} note="open + resolved" />
          <MiniStat label="Authority" value={isOwner ? 'Owner' : 'Admin'} note="access level" />
        </div>
        {reviewable.length ? <div className="mt-5 space-y-3">{reviewable.map((item: DbContribution) => <div key={item.id} className="rounded-[20px] border border-white/8 bg-white/4 p-4"><div className="flex items-center justify-between gap-3"><div><div className="font-medium">{item.user_id.slice(0,8)}</div><div className="text-sm text-[var(--muted)]">{fmtMoney(item.amount)} • {item.status}</div></div><div className="flex gap-2"><button className="action-btn-primary" onClick={() => reviewContribution(item.id,'approved')}>Approve</button><button className="action-btn-secondary" onClick={() => reviewContribution(item.id,'rejected')}>Reject</button></div></div></div>)}</div> : null}
      </Card>
    </div>
  );
}

function ThemePicker({ theme, setTheme, compact = false }: { theme: Theme; setTheme: (theme: Theme) => void; compact?: boolean }) {
  return (
    <div className={cn('mt-4 grid gap-2 grid-cols-3')}>
      {(['fintech', 'gold', 'neon'] as Theme[]).map((item) => (
        <button
          key={item}
          onClick={() => setTheme(item)}
          className={cn(
            'rounded-2xl border px-3 py-2 text-sm transition',
            theme === item ? 'border-[var(--accent-1)] bg-[var(--accent-soft)] text-[var(--text)]' : 'border-white/8 bg-white/4 text-[var(--muted)]',
          )}
        >
          {item === 'fintech' ? 'Fintech' : item === 'gold' ? 'Gold' : 'Neon'}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-2 text-sm font-medium text-[var(--muted)]">{label}</div>
      {children}
    </label>
  );
}

function Card({
  title,
  badge,
  action,
  children,
}: {
  title: string;
  badge?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[28px] border border-white/8 bg-white/4 p-5 md:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.28em] text-[var(--muted)]">{title}</div>
          {badge ? <div className="mt-2 inline-flex rounded-full border border-white/8 px-3 py-1 text-xs text-[var(--muted)]">{badge}</div> : null}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function MetricCard({
  label,
  value,
  note,
  accent,
}: {
  label: string;
  value: string;
  note: string;
  accent: string;
}) {
  return (
    <motion.div whileHover={{ y: -2 }} className="rounded-[28px] border border-white/8 bg-white/4 p-5 md:p-6">
      <div className="text-xs uppercase tracking-[0.28em] text-[var(--muted)]">{label}</div>
      <div className="mt-4 text-4xl font-semibold tracking-tight">{value}</div>
      <div className="mt-3 text-sm text-[var(--muted)]">{note}</div>
    </motion.div>
  );
}

function MiniStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-[22px] border border-white/8 bg-white/4 p-4">
      <div className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{label}</div>
      <div className="mt-3 text-3xl font-semibold tracking-tight">{value}</div>
      <div className="mt-2 text-sm text-[var(--muted)]">{note}</div>
    </div>
  );
}

function RightRailCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[28px] border border-white/8 bg-white/4 p-5 md:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="text-xs uppercase tracking-[0.28em] text-[var(--muted)]">{title}</div>
        {action ? <div className="text-xs text-[var(--muted)]">{action}</div> : null}
      </div>
      {children}
    </div>
  );
}

function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
  compact = false,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-[28px] border border-dashed border-white/10 bg-white/3 text-center', compact ? 'min-h-[180px] p-6' : 'min-h-[240px] p-8')}>
      <div className="mb-4 rounded-2xl border border-white/10 bg-white/6 p-4">
        <Sparkles size={22} />
      </div>
      <div className="text-2xl font-semibold">{title}</div>
      <div className="mt-3 max-w-md text-sm leading-6 text-[var(--muted)]">{body}</div>
      {actionLabel && onAction ? (
        <button className="action-btn-primary mt-6" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

function RingMeter({ value }: { value?: number | null }) {
  const safe = Math.max(0, Math.min(100, Math.round(value ?? 0)));
  return (
    <div className="flex items-center justify-center">
      <div
        className="flex h-32 w-32 items-center justify-center rounded-full"
        style={{
          background: `conic-gradient(var(--accent-1) ${safe * 3.6}deg, rgba(255,255,255,.08) 0deg)`,
        }}
      >
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[var(--bg)] text-2xl font-semibold">
          {safe}
        </div>
      </div>
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={{ y: 18, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 12, opacity: 0, scale: 0.98 }}
        className="w-full max-w-2xl rounded-[34px] border border-white/10 bg-[var(--card)] p-6 shadow-[0_24px_90px_rgba(0,0,0,.45)]"
      >
        <div className="mb-6 flex items-center justify-between gap-3">
          <h3 className="text-2xl font-semibold tracking-tight">{title}</h3>
          <button className="action-btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function ShellLoader({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn('flex items-center justify-center', compact ? 'min-h-[320px]' : 'min-h-screen')}>
      <div className="inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-sm text-[var(--muted)]">
        <LoaderCircle className="animate-spin" size={18} />
        Loading Bean Ekub…
      </div>
    </div>
  );
}