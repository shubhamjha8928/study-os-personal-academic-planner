import type {
  AcademicDataset,
  ChapterStatus,
  ChapterSubtasks,
  PriorityLevel,
  SubtaskKey,
} from '../types';

export const SUBTASK_DEFS: { key: SubtaskKey; label: string; short: string }[] = [
  { key: 'lectures', label: 'Lessons / Class', short: 'LES' },
  { key: 'concepts', label: 'Concept Learning', short: 'CON' },
  { key: 'notes', label: 'Notes', short: 'NOT' },
  { key: 'textbook', label: 'Textbook Exercises', short: 'TXT' },
  { key: 'pyqs', label: 'Practice Questions', short: 'PRC' },
  { key: 'revision', label: 'Revision', short: 'REV' },
  { key: 'tests', label: 'Chapter Tests', short: 'TST' },
];

export const TERM_OPTIONS = ['Term 1', 'Term 2', 'Full Year'];

export const DEFAULT_SUBTASKS: ChapterSubtasks = {
  lectures: false,
  concepts: false,
  notes: false,
  textbook: false,
  pyqs: false,
  revision: false,
  tests: false,
};

export const PRIORITY_TEXT_STYLES: Record<PriorityLevel, string> = {
  High: 'text-rose-600 dark:text-rose-400',
  Medium: 'text-amber-600 dark:text-amber-400',
  Low: 'text-slate-500 dark:text-slate-400',
};

export const STATUS_TEXT_STYLES: Record<ChapterStatus, string> = {
  'Not Started': 'text-slate-500 dark:text-slate-400',
  'In Progress': 'text-indigo-600 dark:text-indigo-400',
  Completed: 'text-emerald-600 dark:text-emerald-400',
};

export const SUBJECT_COLORS = [
  '#4F46E5',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
];

export const LOCAL_DB_KEY = 'study_os_local_data_v3';
export const SUPABASE_CFG_KEY = 'study_os_supabase_cfg_v1';
export const ACTIVE_TIMER_KEY = 'study_os_active_timer_v1';

export const uuid = (): string => {
  if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
};

export const toLocalDateStr = (d: Date | string = new Date()): string => {
  const dt = d instanceof Date ? d : new Date(`${d}T00:00:00`);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const todayStr = (): string => toLocalDateStr(new Date());

export const addDays = (dateStr: string, days: number): string => {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalDateStr(d);
};

export const diffDays = (fromStr: string, toStr: string): number => {
  const a = new Date(`${fromStr}T00:00:00`);
  const b = new Date(`${toStr}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
};

export const getWeekStart = (dateStr: string): string => {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toLocalDateStr(d);
};

export const getWeekKey = (dateStr: string): string => {
  const mon = new Date(`${getWeekStart(dateStr)}T00:00:00`);
  const jan1 = new Date(mon.getFullYear(), 0, 1);
  const weekNum = Math.ceil(((mon.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);
  return `${mon.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
};

export const getMonthKey = (dateStr: string): string => dateStr.slice(0, 7);

export const getPrevMonthKey = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const getNextMonthKey = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const formatMonthLabel = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

export const formatNiceDate = (dateStr: string | null | undefined): string => {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatShortDate = (dateStr: string): string => {
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const formatDuration = (mins: number): string => {
  const m = Math.round(mins || 0);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`;
};

export const formatHoursDec = (mins: number): string => ((mins || 0) / 60).toFixed(1);

export const formatClock = (totalSeconds: number): string => {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

export const computeChapterMetrics = (
  subtasks?: Partial<ChapterSubtasks>
): { subtasks: ChapterSubtasks; completion_pct: number; status: ChapterStatus } => {
  const merged: ChapterSubtasks = { ...DEFAULT_SUBTASKS, ...(subtasks || {}) };
  const done = SUBTASK_DEFS.reduce((acc, s) => acc + (merged[s.key] ? 1 : 0), 0);
  const pct = Math.round((done / SUBTASK_DEFS.length) * 100);
  const status: ChapterStatus =
    done === 0 ? 'Not Started' : done === SUBTASK_DEFS.length ? 'Completed' : 'In Progress';
  return { subtasks: merged, completion_pct: pct, status };
};

export const emptyDataset = (): AcademicDataset => ({
  subjects: [],
  chapters: [],
  tasks: [],
  study_sessions: [],
  revisions: [],
  exams: [],
  planner_goals: [],
});

export const loadLocalData = (): AcademicDataset | null => {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (!raw) return null;
    return { ...emptyDataset(), ...JSON.parse(raw) };
  } catch {
    return null;
  }
};

export const saveLocalData = (data: AcademicDataset): void => {
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('LocalStorage save error:', e);
  }
};
