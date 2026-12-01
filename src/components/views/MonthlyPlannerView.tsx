import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AcademicDataset, Subject } from '../../types';
import {
  STATUS_TEXT_STYLES,
  formatDuration,
  formatHoursDec,
  formatMonthLabel,
  formatNiceDate,
  formatShortDate,
  getMonthKey,
  getNextMonthKey,
  getPrevMonthKey,
  todayStr,
} from '../../utils/academic';
import { ChartCanvas } from '../ChartCanvas';
import { Modal } from '../Modal';

interface MonthlyPlannerViewProps {
  data: AcademicDataset;
  subjectMap: Record<string, Subject>;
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

export function MonthlyPlannerView({
  data,
  subjectMap,
  dbUpsertGoal,
  darkMode,
  showToast,
}: MonthlyPlannerViewProps) {
  const [monthKey, setMonthKey] = useState(getMonthKey(todayStr()));
  const prevMonthKey = getPrevMonthKey(monthKey);

  const existingGoal = data.planner_goals.find(
    (g) => g.period_type === 'monthly' && g.period_key === monthKey
  );
  const [targetHrs, setTargetHrs] = useState<number>(existingGoal?.target_hours ?? 140);
  const [targetChaps, setTargetChaps] = useState<number>(
    existingGoal?.target_chapters ?? 6
  );
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  useEffect(() => {
    setTargetHrs(existingGoal?.target_hours ?? 140);
    setTargetChaps(existingGoal?.target_chapters ?? 6);
  }, [monthKey, existingGoal?.target_hours, existingGoal?.target_chapters]);

  const calendarCells = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const firstDay = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
    const cells: (string | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${monthKey}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [monthKey]);

  const calcMonthMetrics = (mKey: string) => {
    const mins = data.study_sessions
      .filter((s) => s.session_date.startsWith(mKey))
      .reduce((a, s) => a + s.duration_minutes, 0);
    const tasks = data.tasks.filter((t) => t.task_date.startsWith(mKey));
    const tasksDone = tasks.filter((t) => t.completed).length;
    const chapsDone = data.chapters.filter(
      (c) => c.status === 'Completed' && (c.completed_at || '').startsWith(mKey)
    ).length;
    const studyDays = new Set(
      data.study_sessions
        .filter((s) => s.session_date.startsWith(mKey))
        .map((s) => s.session_date)
    ).size;
    return {
      mins,
      hours: +(mins / 60).toFixed(1),
      tasksTotal: tasks.length,
      tasksDone,
      chapsDone,
      studyDays,
    };
  };

  const curr = useMemo(() => calcMonthMetrics(monthKey), [data, monthKey]);
  const prev = useMemo(() => calcMonthMetrics(prevMonthKey), [data, prevMonthKey]);

  const hoursDelta = +(curr.hours - prev.hours).toFixed(1);
  const chapsDueThisMonth = data.chapters.filter((c) =>
    (c.target_date || '').startsWith(monthKey)
  );

  const compChartData = useMemo(
    () => ({
      labels: [
        'Study Hours',
        'Chapters Completed',
        'Tasks Completed',
        'Active Study Days',
      ],
      datasets: [
        {
          label: formatMonthLabel(prevMonthKey),
          data: [prev.hours, prev.chapsDone, prev.tasksDone, prev.studyDays],
          backgroundColor: '#94a3b8',
          borderRadius: 6,
        },
        {
          label: formatMonthLabel(monthKey),
          data: [curr.hours, curr.chapsDone, curr.tasksDone, curr.studyDays],
          backgroundColor: '#4F46E5',
          borderRadius: 6,
        },
      ],
    }),
    [prevMonthKey, monthKey, prev, curr]
  );

  const compChartOptions = useMemo(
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
          ticks: { color: darkMode ? '#94a3b8' : '#64748b' },
        },
        x: {
          grid: { display: false },
          ticks: { color: darkMode ? '#cbd5e1' : '#334155' },
        },
      },
    }),
    [darkMode]
  );

  const saveMonthlyGoal = async () => {
    await dbUpsertGoal('monthly', monthKey, Number(targetHrs) || 140, Number(targetChaps) || 6);
    showToast('Monthly targets saved!');
  };

  return (
    <div className="space-y-6">
      {/* Header & Targets */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMonthKey(getPrevMonthKey(monthKey))}
            aria-label="Previous month"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold">
            {formatMonthLabel(monthKey)}
          </div>
          <button
            type="button"
            onClick={() => setMonthKey(getNextMonthKey(monthKey))}
            aria-label="Next month"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMonthKey(getMonthKey(todayStr()))}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            Current Month
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500 dark:text-slate-400">
            Target Hours:
          </span>
          <input
            type="number"
            min="1"
            max="500"
            value={targetHrs}
            onChange={(e) => setTargetHrs(Number(e.target.value))}
            className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono font-bold tabular-nums"
          />
          <span className="font-semibold text-slate-500 dark:text-slate-400 ml-1">
            Chapter Target:
          </span>
          <input
            type="number"
            min="0"
            max="50"
            value={targetChaps}
            onChange={(e) => setTargetChaps(Number(e.target.value))}
            className="w-14 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono font-bold tabular-nums"
          />
          <button
            type="button"
            onClick={saveMonthlyGoal}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
          >
            Save Target
          </button>
        </div>
      </div>

      {/* Monthly KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Monthly Study Hours
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums">
              {curr.hours}h
            </span>
            <span className="text-xs text-slate-400 tabular-nums">
              / {targetHrs}h target
            </span>
          </div>
          <div
            className={`text-xs font-semibold mt-1 tabular-nums ${
              hoursDelta >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500'
            }`}
          >
            {hoursDelta >= 0 ? `+${hoursDelta}h` : `${hoursDelta}h`} vs last month
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Chapter Completion Target
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums">
              {curr.chapsDone}
            </span>
            <span className="text-xs text-slate-400 tabular-nums">
              / {targetChaps} target
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {chapsDueThisMonth.length} chapters due this month
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Tasks Completed
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums">
            {curr.tasksDone}{' '}
            <span className="text-sm font-normal text-slate-400">
              / {curr.tasksTotal}
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Prev month: {prev.tasksDone} done
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Active Study Days
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
            {curr.studyDays}d
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Prev month: {prev.studyDays}d
          </div>
        </div>
      </div>

      {/* Full Month Calendar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-7 gap-2 mb-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {calendarCells.map((dateStr, idx) => {
            if (!dateStr) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="h-20 sm:h-24 rounded-xl bg-slate-50/60 dark:bg-slate-950/30"
                />
              );
            }
            const isToday = dateStr === todayStr();
            const dayMins = data.study_sessions
              .filter((s) => s.session_date === dateStr)
              .reduce((a, s) => a + s.duration_minutes, 0);
            const dayTasks = data.tasks.filter((t) => t.task_date === dateStr);
            const dayExams = data.exams.filter((e) => e.exam_date === dateStr);
            const dayRevs = data.revisions.filter(
              (r) => r.scheduled_date === dateStr && !r.completed
            );

            return (
              <button
                type="button"
                key={dateStr}
                onClick={() => setSelectedDay(dateStr)}
                className={`h-20 sm:h-24 p-2 rounded-xl border text-left flex flex-col justify-between transition-colors hover:border-indigo-400 cursor-pointer ${
                  isToday
                    ? 'border-indigo-600 bg-indigo-50/40 dark:bg-indigo-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      isToday ? 'text-indigo-600 dark:text-indigo-400' : ''
                    }`}
                  >
                    {Number(dateStr.slice(8))}
                  </span>
                  {dayMins > 0 && (
                    <span className="text-[11px] font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatHoursDec(dayMins)}h
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 overflow-hidden w-full text-[11px]">
                  {dayExams.map((ex) => (
                    <div
                      key={ex.id}
                      className="truncate font-semibold text-rose-600 dark:text-rose-400"
                    >
                      {ex.title}
                    </div>
                  ))}
                  {dayRevs.length > 0 && (
                    <div className="truncate font-semibold text-amber-600 dark:text-amber-400">
                      {dayRevs.length} Rev due
                    </div>
                  )}
                  {dayTasks.length > 0 && (
                    <div className="text-slate-500 dark:text-slate-400 truncate tabular-nums">
                      {dayTasks.filter((t) => t.completed).length}/{dayTasks.length} tasks
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Month Comparison & Chapters Due */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">Previous Month Comparison</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            {formatMonthLabel(prevMonthKey)} vs {formatMonthLabel(monthKey)}
          </p>
          <ChartCanvas
            type="bar"
            data={compChartData}
            options={compChartOptions}
            height={230}
          />
        </div>

        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">Chapters Targeted This Month</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Chapters with target date in {formatMonthLabel(monthKey)}
          </p>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {chapsDueThisMonth.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                No chapters have target dates in this month.
              </p>
            ) : (
              chapsDueThisMonth.map((c) => {
                const subj = subjectMap[c.subject_id];
                return (
                  <div
                    key={c.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{c.title}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {subj?.name} · Due {formatShortDate(c.target_date || '')}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                        STATUS_TEXT_STYLES[c.status]
                      }`}
                    >
                      {c.completion_pct}%
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Day Detail Modal */}
      <Modal
        open={Boolean(selectedDay)}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? `Activity on ${formatNiceDate(selectedDay)}` : ''}
      >
        {selectedDay && (
          <div className="space-y-4 text-sm">
            <div>
              <h4 className="font-bold text-xs text-slate-500 dark:text-slate-400 mb-2">
                Study Sessions
              </h4>
              {data.study_sessions.filter((s) => s.session_date === selectedDay)
                .length === 0 ? (
                <p className="text-xs text-slate-400">No timer sessions logged.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.study_sessions
                    .filter((s) => s.session_date === selectedDay)
                    .map((s) => (
                      <div key={s.id} className="py-2 flex justify-between gap-3">
                        <span>
                          {(s.subject_id && subjectMap[s.subject_id]?.name) || 'General'}{' '}
                          — {s.notes || s.mode}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0">
                          {formatDuration(s.duration_minutes)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
            <div>
              <h4 className="font-bold text-xs text-slate-500 dark:text-slate-400 mb-2">
                Planned Tasks
              </h4>
              {data.tasks.filter((t) => t.task_date === selectedDay).length === 0 ? (
                <p className="text-xs text-slate-400">No tasks planned.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.tasks
                    .filter((t) => t.task_date === selectedDay)
                    .map((t) => (
                      <div key={t.id} className="py-2 flex justify-between gap-3">
                        <span className={t.completed ? 'line-through text-slate-400' : ''}>
                          {t.title}
                        </span>
                        <span className="text-xs font-semibold shrink-0">
                          {t.completed ? 'Done' : 'Pending'}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
