import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { Download, Upload } from 'lucide-react';
import type { SupabaseConfig } from '../types';
import { SUPABASE_CFG_KEY } from '../utils/academic';
import { Modal } from './Modal';

interface AuthSupabaseModalProps {
  open: boolean;
  onClose: () => void;
  sbConfig: SupabaseConfig | null;
  setSbConfig: (cfg: SupabaseConfig | null) => void;
  sbClient: SupabaseClient | null;
  user: User | null;
  isManagedCloud: boolean;
  syncLocalToCloud: () => Promise<void>;
  exportBackup: () => void;
  importBackup: (e: ChangeEvent<HTMLInputElement>) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function AuthSupabaseModal({
  open,
  onClose,
  sbConfig,
  setSbConfig,
  sbClient,
  user,
  isManagedCloud,
  syncLocalToCloud,
  exportBackup,
  importBackup,
  showToast,
}: AuthSupabaseModalProps) {
  const [url, setUrl] = useState(sbConfig?.url || '');
  const [anonKey, setAnonKey] = useState(sbConfig?.anonKey || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [busy, setBusy] = useState(false);

  const saveConfig = (e: FormEvent) => {
    e.preventDefault();
    const cfg = { url: url.trim(), anonKey: anonKey.trim() };
    localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify(cfg));
    setSbConfig(cfg);
    showToast('Supabase project connected! Now Sign In or Sign Up.');
  };

  const disconnectSupabase = () => {
    if (sbClient) sbClient.auth.signOut();
    localStorage.removeItem(SUPABASE_CFG_KEY);
    setSbConfig(null);
    setUrl('');
    setAnonKey('');
    showToast('Switched to Local Mode.');
  };

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    if (!sbClient) return;
    setBusy(true);
    try {
      if (authMode === 'signup') {
        const { data, error } = await sbClient.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) showToast('Account created & signed in!');
        else
          showToast(
            'Account created! Check your email to confirm (or disable email confirm in Supabase).'
          );
      } else {
        const { error } = await sbClient.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        showToast('Signed in to Cloud Sync!');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Authentication error', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isManagedCloud ? 'Account & Cloud Sync' : 'Cloud Database (Supabase) & Backup'}
      maxWidth="max-w-xl"
    >
      <div className="space-y-6 text-sm">
        {/* Connection Status */}
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
            user
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
          }`}
        >
          <div>
            <div className="font-bold text-xs">
              {user
                ? 'Cloud Sync Active'
                : sbClient
                ? 'Sign In to Sync Across Devices'
                : 'Local Persistent Mode Active'}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {user
                ? `Signed in as ${user.email}`
                : 'Your study data is saved locally on this device.'}
            </div>
          </div>
          {user && sbClient && (
            <button
              type="button"
              onClick={() => sbClient.auth.signOut()}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>

        {/* Step 1: Supabase Project Credentials (hidden when pre-configured via VITE env vars) */}
        {!isManagedCloud && (
          <form onSubmit={saveConfig} className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs text-slate-500 dark:text-slate-400">
                1. Supabase Project Keys (run schema.sql in SQL Editor first)
              </h4>
              {sbConfig && (
                <button
                  type="button"
                  onClick={disconnectSupabase}
                  className="text-xs text-rose-600 hover:underline cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
              placeholder="Supabase Project URL (https://xxxx.supabase.co)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono"
            />
            <input
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              required
              placeholder="Supabase Anon Public Key"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              Save Supabase Credentials
            </button>
          </form>
        )}

        {/* Step 2: Authentication */}
        {sbClient && !user && (
          <form
            onSubmit={handleAuth}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs text-slate-500 dark:text-slate-400">
                {isManagedCloud ? 'Account Sign In / Sign Up' : '2. User Authentication'}
              </h4>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className={`font-bold cursor-pointer ${
                    authMode === 'signin' ? 'text-indigo-600' : 'text-slate-400'
                  }`}
                >
                  Sign In
                </button>
                <span className="text-slate-400">/</span>
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`font-bold cursor-pointer ${
                    authMode === 'signup' ? 'text-indigo-600' : 'text-slate-400'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
            />
            <button
              disabled={busy}
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Please wait...'
                : authMode === 'signin'
                ? 'Sign In to Cloud'
                : 'Create Cloud Account'}
            </button>
          </form>
        )}

        {/* Step 3: Cloud Sync & JSON Backup */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          {user && (
            <button
              type="button"
              onClick={syncLocalToCloud}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
            >
              Sync Local Data to Cloud
            </button>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={exportBackup}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <label className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" /> Import JSON
              <input
                type="file"
                accept=".json,application/json"
                onChange={importBackup}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>
    </Modal>
  );
}
