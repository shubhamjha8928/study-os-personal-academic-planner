import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { AcademicDataset, Subject } from '../../types';
import {
  addDays,
  formatDuration,
  formatHoursDec,
  formatNiceDate,
  formatShortDate,
  getWeekKey,
  getWeekStart,
  todayStr,
} from '../../utils/academic';
import { ChartCanvas } from '../ChartCanvas';
import { Modal } from '../Modal';

interface WeeklyPlannerViewProps {
  data: AcademicDataset;
  subjectMap: Record<string, Subject>;
  dbInsert: <T extends keyof AcademicDataset>(
    table: T,
    record: Partial<AcademicDataset[T][number]>
  ) => Promise<AcademicDataset[T][number]>;
  dbUpdate: <T extends keyof AcademicDataset>(
    table: T,
    id: string,
    patch: Partial<AcademicDataset[T][number]>
  ) => Promise<void>;
  dbUpsertGoal: (
    periodType: 'weekly' | 'monthly',
    periodKey: string,
    targetHours: number,
    targetChapters: number,
    notes?: string
  ) => Promise<void>;
  darkMode: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function WeeklyPlannerView({
  data,
  subjectMap,
  dbInsert,
  dbUpdate,
  dbUpsertGoal,
  darkMode,
  showToast,
}: WeeklyPlannerViewProps) {
  const [weekStart, setWeekStart] = useState(getWeekStart(todayStr()));
  const weekKey = getWeekKey(weekStart);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );
  const weekEnd = weekDays[6];

  const existingGoal = data.planner_goals.find(
    (g) => g.period_type === 'weekly' && g.period_key === weekKey
  );
  const [targetHrs, setTargetHrs] = useState<number>(existingGoal?.target_hours ?? 35);
  const [targetChaps, setTargetChaps] = useState<number>(
    existingGoal?.target_chapters ?? 2
  );

  useEffect(() => {
    setTargetHrs(existingGoal?.target_hours ?? 35);
    setTargetChaps(existingGoal?.target_chapters ?? 2);
  }, [weekKey, existingGoal?.target_hours, existingGoal?.target_chapters]);

  const [quickDay, setQuickDay] = useState<string | null>(null);
  const [quickForm, setQuickForm] = useState({
    title: '',
    subject_id: '',
    planned_minutes: 60,
  });

  const weekTasks = useMemo(
    () => data.tasks.filter((t) => t.task_date >= weekStart && t.task_date <= weekEnd),
    [data.tasks, weekStart, weekEnd]
  );
  const weekSessions = useMemo(
    () =>
      data.study_sessions.filter(
        (s) => s.session_date >= weekStart && s.session_date <= weekEnd
      ),
    [data.study_sessions, weekStart, weekEnd]
  );

  const totalPlannedMins = weekTasks.reduce((a, t) => a + (t.planned_minutes || 0), 0);
  const totalActualMins = weekSessions.reduce(
    (a, s) => a + (s.duration_minutes || 0),
    0
  );
  const completedTasksCount = weekTasks.filter((t) => t.completed).length;
  const completionRate = weekTasks.length
    ? Math.round((completedTasksCount / weekTasks.length) * 100)
    : 0;
  const targetProgressPct =
    targetHrs > 0
      ? Math.min(100, Math.round((totalActualMins / 60 / targetHrs) * 100))
      : 0;

  const chartData = useMemo(() => {
    const labels = weekDays.map((d) =>
      new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
      })
    );
    const planned = weekDays.map(
      (d) =>
        +(
          weekTasks
            .filter((t) => t.task_date === d)
            .reduce((a, t) => a + t.planned_minutes, 0) / 60
        ).toFixed(2)
    );
    const actual = weekDays.map(
      (d) =>
        +(
          weekSessions
            .filter((s) => s.session_date === d)
            .reduce((a, s) => a + s.duration_minutes, 0) / 60
        ).toFixed(2)
    );
    return {
      labels,
      datasets: [
        {
          label: 'Planned Hours',
          data: planned,
          backgroundColor: '#94a3b8',
          borderRadius: 6,
        },
        {
          label: 'Actual Studied Hours',
          data: actual,
          backgroundColor: '#4F46E5',
          borderRadius: 6,
        },
      ],
    };
  }, [weekDays, weekTasks, weekSessions]);

  const chartOptions = useMemo(
    () => ({
      plugins: {
        legend: { labels: { color: darkMode ? '#cbd5e1' : '#334155' } },
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: {
            color: darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.18)',
          },
          ticks: {
            color: darkMode ? '#94a3b8' : '#64748b',
            callback: (v: string | number) => `${v}h`,
          },
        },
        x: {
          grid: { display: false },
          ticks: { color: darkMode ? '#cbd5e1' : '#334155' },
        },
      },
    }),
    [darkMode]
  );

  const saveWeeklyGoal = async () => {
    await dbUpsertGoal('weekly', weekKey, Number(targetHrs) || 35, Number(targetChaps) || 2);
    showToast('Weekly targets saved!');
  };

  const addQuickTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickForm.title.trim() || !quickDay) return;
    await dbInsert('tasks', {
      task_date: quickDay,
      title: quickForm.title.trim(),
      subject_id: quickForm.subject_id || null,
      chapter_id: null,
      planned_minutes: Number(quickForm.planned_minutes) || 60,
      actual_minutes: 0,
      priority: 'Medium',
      completed: false,
    });
    setQuickForm({ title: '', subject_id: '', planned_minutes: 60 });
    setQuickDay(null);
    showToast('Task scheduled!');
  };

  return (
    <div className="space-y-6">
      {/* Week Switcher & Targets */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWeekStart(addDays(weekStart, -7))}
            aria-label="Previous week"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold">
            {formatShortDate(weekStart)} – {formatShortDate(weekEnd)}{' '}
            <span className="text-xs font-mono text-indigo-600 dark:text-indigo-400 ml-1">
              ({weekKey})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setWeekStart(addDays(weekStart, 7))}
            aria-label="Next week"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(getWeekStart(todayStr()))}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            This Week
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500 dark:text-slate-400">
            Weekly Goal (hrs):
          </span>
          <input
            type="number"
            min="1"
            max="120"
            value={targetHrs}
            onChange={(e) => setTargetHrs(Number(e.target.value))}
            className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono font-bold tabular-nums"
          />
          <span className="font-semibold text-slate-500 dark:text-slate-400 ml-1">
            Chapters:
          </span>
          <input
            type="number"
            min="0"
            max="30"
            value={targetChaps}
            onChange={(e) => setTargetChaps(Number(e.target.value))}
            className="w-14 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono font-bold tabular-nums"
          />
          <button
            type="button"
            onClick={saveWeeklyGoal}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
          >
            Save Target
          </button>
        </div>
      </div>

      {/* Weekly KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Actual vs Target Hours
          </div>
          <div className="text-2xl font-extrabold mt-1 font-mono tabular-nums">
            {formatHoursDec(totalActualMins)}h{' '}
            <span className="text-sm font-normal text-slate-400">/ {targetHrs}h</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-indigo-600" style={{ width: `${targetProgressPct}%` }} />
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Planned Task Load
          </div>
          <div className="text-2xl font-extrabold mt-1 font-mono tabular-nums">
            {formatHoursDec(totalPlannedMins)}h
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {weekTasks.length} scheduled tasks
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Task Completion Rate
          </div>
          <div className="text-2xl font-extrabold mt-1 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {completionRate}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {completedTasksCount} of {weekTasks.length} done
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Daily Study Average
          </div>
          <div className="text-2xl font-extrabold mt-1 font-mono tabular-nums">
            {(totalActualMins / 60 / 7).toFixed(1)}h
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Target: {(targetHrs / 7).toFixed(1)}h / day
          </div>
        </div>
      </div>

      {/* Mon-Sun Calendar Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        {weekDays.map((day) => {
          const isToday = day === todayStr();
          const dTasks = weekTasks.filter((t) => t.task_date === day);
          const dSessMins = weekSessions
            .filter((s) => s.session_date === day)
            .reduce((a, s) => a + s.duration_minutes, 0);
          const label = new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', {
            weekday: 'short',
          });
          const dayNum = day.slice(8);
          return (
            <div
              key={day}
              className={`p-3 rounded-2xl border flex flex-col min-h-[220px] ${
                isToday
                  ? 'border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-xs font-semibold text-slate-400">{label}</span>
                  <div
                    className={`text-sm font-extrabold ${
                      isToday ? 'text-indigo-600 dark:text-indigo-400' : ''
                    }`}
                  >
                    {dayNum}{' '}
                    {new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', {
                      month: 'short',
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickDay(day)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                  title="Quick add task"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto">
                {dTasks.map((t) => {
                  const subj = t.subject_id ? subjectMap[t.subject_id] : undefined;
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() =>
                        dbUpdate('tasks', t.id, { completed: !t.completed })
                      }
                      className={`w-full text-left py-2 text-xs cursor-pointer transition-opacity ${
                        t.completed ? 'line-through text-slate-400 opacity-70' : ''
                      }`}
                    >
                      <div className="font-semibold line-clamp-2">{t.title}</div>
                      <div className="flex items-center justify-between mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span style={{ color: subj?.color }}>
                          {subj?.code || 'General'}
                        </span>
                        <span className="font-mono">{t.planned_minutes}m</span>
                      </div>
                    </button>
                  );
                })}
                {dTasks.length === 0 && (
                  <div className="text-xs text-slate-400 text-center py-6">
                    Free / Rest
                  </div>
                )}
              </div>
              <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Logged</span>
                <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatDuration(dSessMins)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Planned vs Actual Chart + Subject Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">
            Planned vs Actual Study Hours (Mon–Sun)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Planned task hours compared against Timer logged hours
          </p>
          <ChartCanvas type="bar" data={chartData} options={chartOptions} height={240} />
        </div>

        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">Subject-wise Weekly Workload</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Actual logged hours vs your weekly subject targets
          </p>
          <div className="space-y-3.5">
            {data.subjects.map((s) => {
              const actualM = weekSessions
                .filter((ss) => ss.subject_id === s.id)
                .reduce((a, ss) => a + ss.duration_minutes, 0);
              const plannedM = weekTasks
                .filter((t) => t.subject_id === s.id)
                .reduce((a, t) => a + t.planned_minutes, 0);
              const targetM = (s.target_hours_weekly || 10) * 60;
              const pct = Math.min(100, Math.round((actualM / targetM) * 100));
              return (
                <div key={s.id}>
                  <div className="flex justify-between text-xs font-semibold mb-1 gap-2">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatHoursDec(actualM)}h actual · {formatHoursDec(plannedM)}h plan /{' '}
                      {s.target_hours_weekly}h
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: s.color }}
                    />
                  </div>
                </div>
              );
            })}
            {data.subjects.length === 0 && (
              <p className="text-xs text-slate-400">No subjects added yet.</p>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(quickDay)}
        onClose={() => setQuickDay(null)}
        title={`Quick Add Task (${quickDay ? formatNiceDate(quickDay) : ''})`}
      >
        <form onSubmit={addQuickTask} className="space-y-3">
          <input
            required
            value={quickForm.title}
            onChange={(e) => setQuickForm({ ...quickForm, title: e.target.value })}
            placeholder="Task title..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={quickForm.subject_id}
              onChange={(e) => setQuickForm({ ...quickForm, subject_id: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="">General</option>
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="10"
              step="5"
              value={quickForm.planned_minutes}
              onChange={(e) =>
                setQuickForm({ ...quickForm, planned_minutes: Number(e.target.value) })
              }
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              placeholder="Minutes"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQuickDay(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
