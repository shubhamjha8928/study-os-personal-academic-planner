import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
} from 'react';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarRange,
  Check,
  Cloud,
  Download,
  Flame,
  LayoutDashboard,
  Menu,
  Moon,
  Repeat,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type {
  AcademicDataset,
  AcademicStats,
  ActiveTab,
  SupabaseConfig,
  TimerState,
} from './types';
import {
  ACTIVE_TIMER_KEY,
  SUPABASE_CFG_KEY,
  addDays,
  diffDays,
  emptyDataset,
  formatClock,
  formatDuration,
  getMonthKey,
  getWeekStart,
  loadLocalData,
  saveLocalData,
  todayStr,
  uuid,
} from './utils/academic';
import { AuthSupabaseModal } from './components/AuthSupabaseModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { DashboardView } from './components/views/DashboardView';
import { SubjectsChaptersView } from './components/views/SubjectsChaptersView';
import { DailyPlannerView } from './components/views/DailyPlannerView';
import { WeeklyPlannerView } from './components/views/WeeklyPlannerView';
import { MonthlyPlannerView } from './components/views/MonthlyPlannerView';
import { StudyTimerView } from './components/views/StudyTimerView';
import { RevisionsView } from './components/views/RevisionsView';
import { AnalyticsView } from './components/views/AnalyticsView';

export default function App() {
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem('study_os_theme') === 'dark'
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('study_os_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<{
    msg: string;
    type: 'success' | 'error';
    id: number;
  } | null>(null);

  const showToast = useCallback(
    (msg: string, type: 'success' | 'error' = 'success') => {
      const id = Date.now();
      setToast({ msg, type, id });
      setTimeout(() => {
        setToast((prev) => (prev && prev.id === id ? null : prev));
      }, 3000);
    },
    []
  );

  const envSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const envSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const isManagedCloud = Boolean(envSupabaseUrl && envSupabaseAnonKey);

  // Supabase Config & Auth State
  const [sbConfig, setSbConfig] = useState<SupabaseConfig | null>(() => {
    if (envSupabaseUrl && envSupabaseAnonKey) {
      return { url: envSupabaseUrl, anonKey: envSupabaseAnonKey };
    }
    try {
      return JSON.parse(localStorage.getItem(SUPABASE_CFG_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [sbClient, setSbClient] = useState<SupabaseClient | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);

  // Core Academic Data
  const [data, setData] = useState<AcademicDataset>(() => {
    const existing = loadLocalData();
    if (existing) return existing;
    const empty = emptyDataset();
    saveLocalData(empty);
    return empty;
  });

  const isCloud = Boolean(sbClient && user);

  useEffect(() => {
    if (!isCloud) saveLocalData(data);
  }, [data, isCloud]);

  useEffect(() => {
    if (!sbConfig?.url || !sbConfig?.anonKey) {
      setSbClient(null);
      setUser(null);
      return;
    }
    try {
      const client = createClient(sbConfig.url.trim(), sbConfig.anonKey.trim());
      setSbClient(client);
      client.auth.getSession().then(({ data: { session } }) => {
        setUser(session?.user || null);
      });
      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user || null);
      });
      return () => subscription.unsubscribe();
    } catch (err) {
      console.error('Supabase init error:', err);
      showToast('Invalid Supabase URL or Key', 'error');
    }
  }, [sbConfig, showToast]);

  const fetchCloudData = useCallback(async () => {
    if (!sbClient || !user) return;
    setLoadingCloud(true);
    try {
      const tables: (keyof AcademicDataset)[] = [
        'subjects',
        'chapters',
        'tasks',
        'study_sessions',
        'revisions',
        'exams',
        'planner_goals',
      ];
      const results = await Promise.all(
        tables.map((t) => sbClient.from(t).select('*').eq('user_id', user.id))
      );
      const next = emptyDataset();
      tables.forEach((t, idx) => {
        if (results[idx].error) throw results[idx].error;
        (next[t] as unknown[]) = results[idx].data || [];
      });
      setData(next);
    } catch (err) {
      console.error(err);
      showToast(
        'Cloud fetch failed: ' +
          (err instanceof Error ? err.message : 'Check schema.sql'),
        'error'
      );
    } finally {
      setLoadingCloud(false);
    }
  }, [sbClient, user, showToast]);

  useEffect(() => {
    if (sbClient && user) fetchCloudData();
  }, [sbClient, user, fetchCloudData]);

  // Unified CRUD Helpers
  const dbInsert = useCallback(
    async <T extends keyof AcademicDataset>(
      table: T,
      record: Partial<AcademicDataset[T][number]>
    ): Promise<AcademicDataset[T][number]> => {
      const item = {
        ...record,
        id: (record as { id?: string }).id || uuid(),
        user_id: user?.id || 'local-user',
      } as AcademicDataset[T][number];

      setData((prev) => ({ ...prev, [table]: [...prev[table], item] }));

      if (sbClient && user) {
        const { error } = await sbClient
          .from(table)
          .insert(item as unknown as Record<string, unknown>);
        if (error) {
          showToast(`Save error (${table}): ${error.message}`, 'error');
          fetchCloudData();
        }
      }
      return item;
    },
    [sbClient, user, showToast, fetchCloudData]
  );

  const dbUpdate = useCallback(
    async <T extends keyof AcademicDataset>(
      table: T,
      id: string,
      patch: Partial<AcademicDataset[T][number]>
    ): Promise<void> => {
      setData((prev) => ({
        ...prev,
        [table]: prev[table].map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
      if (sbClient && user) {
        const { error } = await sbClient
          .from(table)
          .update(patch as Record<string, unknown>)
          .eq('id', id)
          .eq('user_id', user.id);
        if (error) {
          showToast(`Update error (${table}): ${error.message}`, 'error');
          fetchCloudData();
        }
      }
    },
    [sbClient, user, showToast, fetchCloudData]
  );

  const dbDelete = useCallback(
    async (table: keyof AcademicDataset, id: string): Promise<void> => {
      setData((prev) => {
        const next: AcademicDataset = {
          ...prev,
          [table]: prev[table].filter((r) => r.id !== id),
        };
        if (table === 'subjects') {
          next.chapters = prev.chapters.filter((c) => c.subject_id !== id);
          next.revisions = prev.revisions.filter((r) => r.subject_id !== id);
        }
        if (table === 'chapters') {
          next.revisions = prev.revisions.filter((r) => r.chapter_id !== id);
        }
        return next;
      });
      if (sbClient && user) {
        const { error } = await sbClient
          .from(table)
          .delete()
          .eq('id', id)
          .eq('user_id', user.id);
        if (error) {
          showToast(`Delete error (${table}): ${error.message}`, 'error');
          fetchCloudData();
        }
      }
    },
    [sbClient, user, showToast, fetchCloudData]
  );

  const dbUpsertGoal = useCallback(
    async (
      period_type: 'weekly' | 'monthly',
      period_key: string,
      target_hours: number,
      target_chapters: number,
      notes = ''
    ) => {
      const existing = data.planner_goals.find(
        (g) => g.period_type === period_type && g.period_key === period_key
      );
      if (existing) {
        await dbUpdate('planner_goals', existing.id, {
          target_hours,
          target_chapters,
          notes,
        });
      } else {
        await dbInsert('planner_goals', {
          period_type,
          period_key,
          target_hours,
          target_chapters,
          notes,
        });
      }
    },
    [data.planner_goals, dbUpdate, dbInsert]
  );

  const syncLocalToCloud = async () => {
    if (!sbClient || !user) return;
    const local = loadLocalData();
    if (!local) return;
    setLoadingCloud(true);
    try {
      const uid = user.id;
      const remap = <T extends { user_id: string }>(arr: T[]) =>
        arr.map((r) => ({ ...r, user_id: uid }));
      if (local.subjects.length)
        await sbClient.from('subjects').upsert(remap(local.subjects));
      if (local.chapters.length)
        await sbClient.from('chapters').upsert(remap(local.chapters));
      if (local.tasks.length)
        await sbClient.from('tasks').upsert(remap(local.tasks));
      if (local.study_sessions.length)
        await sbClient.from('study_sessions').upsert(remap(local.study_sessions));
      if (local.revisions.length)
        await sbClient.from('revisions').upsert(remap(local.revisions));
      if (local.exams.length)
        await sbClient.from('exams').upsert(remap(local.exams));
      if (local.planner_goals.length)
        await sbClient.from('planner_goals').upsert(remap(local.planner_goals));
      await fetchCloudData();
      showToast('Local data synced to Supabase!');
    } catch (err) {
      showToast(
        'Sync error: ' + (err instanceof Error ? err.message : 'Failed'),
        'error'
      );
    } finally {
      setLoadingCloud(false);
    }
  };

  // Global Study Timer Engine
  const [timer, setTimer] = useState<TimerState>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_TIMER_KEY) || 'null');
      if (saved) return saved;
    } catch {
      // ignore
    }
    return {
      mode: 'Stopwatch',
      pomodoroMins: 50,
      running: false,
      startedAtMs: null,
      accumulatedSec: 0,
      subjectId: '',
      chapterId: '',
      notes: '',
    };
  });
  const [tickNow, setTickNow] = useState(Date.now());

  useEffect(() => {
    localStorage.setItem(ACTIVE_TIMER_KEY, JSON.stringify(timer));
  }, [timer]);

  useEffect(() => {
    if (!timer.running) return;
    const id = setInterval(() => setTickNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [timer.running]);

  const elapsedSeconds = useMemo(() => {
    const extra =
      timer.running && timer.startedAtMs
        ? Math.floor((tickNow - timer.startedAtMs) / 1000)
        : 0;
    return Math.max(0, timer.accumulatedSec + extra);
  }, [timer.running, timer.startedAtMs, timer.accumulatedSec, tickNow]);

  const displaySeconds =
    timer.mode === 'Pomodoro'
      ? Math.max(0, timer.pomodoroMins * 60 - elapsedSeconds)
      : elapsedSeconds;

  const finishAndSaveTimer = useCallback(
    async (autoEnded = false) => {
      const totalSec =
        timer.running && timer.startedAtMs
          ? timer.accumulatedSec +
            Math.floor((Date.now() - timer.startedAtMs) / 1000)
          : timer.accumulatedSec;
      const mins = Math.max(1, Math.round(totalSec / 60));
      if (totalSec < 15 && !autoEnded) {
        showToast('Study at least 15 seconds before saving a session.', 'error');
        return;
      }
      await dbInsert('study_sessions', {
        subject_id: timer.subjectId || null,
        chapter_id: timer.chapterId || null,
        session_date: todayStr(),
        duration_minutes: mins,
        mode: timer.mode,
        notes: timer.notes || `${timer.mode} focus session`,
        started_at: new Date().toISOString(),
      });
      setTimer((prev) => ({
        ...prev,
        running: false,
        startedAtMs: null,
        accumulatedSec: 0,
        notes: '',
      }));
      showToast(`Saved ${formatDuration(mins)} study session!`);
    },
    [timer, dbInsert, showToast]
  );

  useEffect(() => {
    if (
      timer.running &&
      timer.mode === 'Pomodoro' &&
      elapsedSeconds >= timer.pomodoroMins * 60
    ) {
      finishAndSaveTimer(true);
    }
  }, [timer.running, timer.mode, timer.pomodoroMins, elapsedSeconds, finishAndSaveTimer]);

  // Derived Global Analytics
  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );
  const chapterMap = useMemo(
    () => Object.fromEntries(data.chapters.map((c) => [c.id, c])),
    [data.chapters]
  );

  const stats: AcademicStats = useMemo(() => {
    const today = todayStr();
    const weekStart = getWeekStart(today);
    const weekEnd = addDays(weekStart, 6);
    const monthPrefix = getMonthKey(today);

    const totalChapters = data.chapters.length;
    const completedChapters = data.chapters.filter(
      (c) => c.status === 'Completed'
    ).length;
    const ongoingChapters = data.chapters.filter(
      (c) => c.status === 'In Progress'
    ).length;
    const pendingChapters = data.chapters.filter(
      (c) => c.status === 'Not Started'
    ).length;
    const overallPct = totalChapters
      ? Math.round(
          data.chapters.reduce((s, c) => s + (c.completion_pct || 0), 0) /
            totalChapters
        )
      : 0;

    const dailyMins = data.study_sessions
      .filter((s) => s.session_date === today)
      .reduce((a, s) => a + s.duration_minutes, 0);
    const weeklyMins = data.study_sessions
      .filter((s) => s.session_date >= weekStart && s.session_date <= weekEnd)
      .reduce((a, s) => a + s.duration_minutes, 0);
    const monthlyMins = data.study_sessions
      .filter((s) => s.session_date.startsWith(monthPrefix))
      .reduce((a, s) => a + s.duration_minutes, 0);
    const totalMins = data.study_sessions.reduce(
      (a, s) => a + s.duration_minutes,
      0
    );

    const activeDates = new Set<string>();
    data.study_sessions.forEach((s) => {
      if (s.duration_minutes > 0) activeDates.add(s.session_date);
    });
    data.tasks.forEach((t) => {
      if (t.completed) activeDates.add(t.task_date);
    });

    let streak = 0;
    let cursor = activeDates.has(today) ? today : addDays(today, -1);
    while (activeDates.has(cursor)) {
      streak++;
      cursor = addDays(cursor, -1);
    }

    const sortedDates = Array.from(activeDates).sort();
    let longestStreak = 0;
    let run = 0;
    sortedDates.forEach((d, idx) => {
      if (idx === 0 || diffDays(sortedDates[idx - 1], d) === 1) run++;
      else run = 1;
      if (run > longestStreak) longestStreak = run;
    });

    const dueRevisionsCount = data.revisions.filter(
      (r) => !r.completed && r.scheduled_date <= today
    ).length;
    const overdueTasksCount = data.tasks.filter(
      (t) => !t.completed && t.task_date < today
    ).length;

    return {
      today,
      weekStart,
      weekEnd,
      monthPrefix,
      totalChapters,
      completedChapters,
      ongoingChapters,
      pendingChapters,
      overallPct,
      dailyMins,
      weeklyMins,
      monthlyMins,
      totalMins,
      streak,
      longestStreak,
      activeDates,
      dueRevisionsCount,
      overdueTasksCount,
    };
  }, [data]);

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `study-os-backup-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON downloaded!');
  };

  const importBackup = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        const clean = { ...emptyDataset(), ...parsed };
        setData(clean);
        if (!isCloud) saveLocalData(clean);
        showToast(
          'Backup restored! Click "Sync Local Data to Cloud" if using Supabase.'
        );
      } catch {
        showToast('Invalid backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const nextExam = useMemo(
    () =>
      [...data.exams]
        .filter((e) => e.exam_date >= todayStr())
        .sort((a, b) => a.exam_date.localeCompare(b.exam_date))[0] || null,
    [data.exams]
  );
  const nextExamDaysLeft = nextExam
    ? Math.max(0, diffDays(todayStr(), nextExam.exam_date))
    : null;

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number | null;
    live?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'subjects', label: 'Subjects & Chapters', icon: BookOpen },
    {
      id: 'daily',
      label: 'Daily Planner',
      icon: Calendar,
      badge: stats.overdueTasksCount || null,
    },
    { id: 'weekly', label: 'Weekly Planner', icon: CalendarRange },
    { id: 'monthly', label: 'Monthly Planner', icon: CalendarDays },
    { id: 'timer', label: 'Study Timer', icon: Timer, live: timer.running },
    {
      id: 'revisions',
      label: 'Revisions',
      icon: Repeat,
      badge: stats.dueRevisionsCount || null,
    },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-extrabold text-sm">
                OS
              </div>
              <div>
                <h1 className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white leading-none">
                  STUDY OS
                </h1>
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">
                  Academic Planner
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {nextExam && nextExamDaysLeft !== null && (
            <div className="mt-3.5 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900/50 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 truncate">
                {nextExam.title}
              </span>
              <span className="text-xs font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0">
                {nextExamDaysLeft === 0 ? 'Today' : `${nextExamDaysLeft}d`}
              </span>
            </div>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const IconComp = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <IconComp className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.live && (
                  <span
                    className={`text-[11px] font-mono tabular-nums font-bold ${
                      active
                        ? 'text-white'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatClock(displaySeconds)}
                  </span>
                )}
                {!item.live && item.badge ? (
                  <span
                    className={`text-xs font-mono font-bold tabular-nums ${
                      active ? 'text-white' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <span className="truncate">
              {isCloud && user
                ? user.email
                : isManagedCloud
                ? 'Sign In / Cloud Sync'
                : 'Local Mode (Offline)'}
            </span>
            <Cloud className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {darkMode ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              {darkMode ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={exportBackup}
              title="Download JSON Backup"
              aria-label="Download JSON Backup"
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block truncate">
                {new Date().toLocaleDateString('en-IN', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />

            {(timer.running || elapsedSeconds > 0) && activeTab !== 'timer' && (
              <button
                type="button"
                onClick={() => setActiveTab('timer')}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-mono font-bold tabular-nums whitespace-nowrap cursor-pointer"
              >
                <Timer className="w-3.5 h-3.5" />
                {formatClock(displaySeconds)}
              </button>
            )}

            <div className="flex items-center gap-1.5 text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
              <Flame className="w-4 h-4" />
              <span>{stats.streak}d Streak</span>
            </div>

            {loadingCloud && (
              <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold whitespace-nowrap">
                Syncing...
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              data={data}
              stats={stats}
              subjectMap={subjectMap}
              chapterMap={chapterMap}
              dbInsert={dbInsert}
              dbUpdate={dbUpdate}
              dbDelete={dbDelete}
              setActiveTab={setActiveTab}
              darkMode={darkMode}
            />
          )}
          {activeTab === 'subjects' && (
            <SubjectsChaptersView
              data={data}
              subjectMap={subjectMap}
              dbInsert={dbInsert}
              dbUpdate={dbUpdate}
              dbDelete={dbDelete}
              showToast={showToast}
            />
          )}
          {activeTab === 'daily' && (
            <DailyPlannerView
              data={data}
              subjectMap={subjectMap}
              chapterMap={chapterMap}
              dbInsert={dbInsert}
              dbUpdate={dbUpdate}
              dbDelete={dbDelete}
              showToast={showToast}
            />
          )}
          {activeTab === 'weekly' && (
            <WeeklyPlannerView
              data={data}
              subjectMap={subjectMap}
              dbInsert={dbInsert}
              dbUpdate={dbUpdate}
              dbUpsertGoal={dbUpsertGoal}
              darkMode={darkMode}
              showToast={showToast}
            />
          )}
          {activeTab === 'monthly' && (
            <MonthlyPlannerView
              data={data}
              subjectMap={subjectMap}
              dbUpsertGoal={dbUpsertGoal}
              darkMode={darkMode}
              showToast={showToast}
            />
          )}
          {activeTab === 'timer' && (
            <StudyTimerView
              data={data}
              stats={stats}
              subjectMap={subjectMap}
              chapterMap={chapterMap}
              timer={timer}
              setTimer={setTimer}
              elapsedSeconds={elapsedSeconds}
              displaySeconds={displaySeconds}
              finishAndSaveTimer={finishAndSaveTimer}
              dbInsert={dbInsert}
              dbDelete={dbDelete}
              showToast={showToast}
            />
          )}
          {activeTab === 'revisions' && (
            <RevisionsView
              data={data}
              subjectMap={subjectMap}
              chapterMap={chapterMap}
              dbInsert={dbInsert}
              dbUpdate={dbUpdate}
              dbDelete={dbDelete}
              showToast={showToast}
            />
          )}
          {activeTab === 'analytics' && (
            <AnalyticsView data={data} stats={stats} darkMode={darkMode} />
          )}
        </main>
      </div>

      <AuthSupabaseModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        sbConfig={sbConfig}
        setSbConfig={setSbConfig}
        sbClient={sbClient}
        user={user}
        isManagedCloud={isManagedCloud}
        syncLocalToCloud={syncLocalToCloud}
        exportBackup={exportBackup}
        importBackup={importBackup}
        showToast={showToast}
      />

      <OfflineIndicator />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2 border ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <Check className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
