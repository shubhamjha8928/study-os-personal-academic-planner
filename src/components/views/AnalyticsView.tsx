import { useMemo } from 'react';
import type { AcademicDataset, AcademicStats } from '../../types';
import {
  addDays,
  formatDuration,
  formatMonthLabel,
  formatNiceDate,
  formatShortDate,
  getMonthKey,
  getPrevMonthKey,
  getWeekStart,
  todayStr,
} from '../../utils/academic';
import { ChartCanvas } from '../ChartCanvas';

interface AnalyticsViewProps {
  data: AcademicDataset;
  stats: AcademicStats;
  darkMode: boolean;
}

export function AnalyticsView({ data, stats, darkMode }: AnalyticsViewProps) {
  const today = todayStr();

  const daily14 = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
    return {
      labels: days.map((d) => formatShortDate(d)),
      hours: days.map(
        (d) =>
          +(
            data.study_sessions
              .filter((s) => s.session_date === d)
              .reduce((a, s) => a + s.duration_minutes, 0) / 60
          ).toFixed(2)
      ),
      tasksDone: days.map(
        (d) => data.tasks.filter((t) => t.task_date === d && t.completed).length
      ),
    };
  }, [data.study_sessions, data.tasks, today]);

  const weekly8 = useMemo(() => {
    const thisMon = getWeekStart(today);
    const weeks = Array.from({ length: 8 }, (_, i) =>
      addDays(thisMon, (i - 7) * 7)
    );
    return {
      labels: weeks.map((w) => formatShortDate(w)),
      hours: weeks.map((w) => {
        const end = addDays(w, 6);
        return +(
          data.study_sessions
            .filter((s) => s.session_date >= w && s.session_date <= end)
            .reduce((a, s) => a + s.duration_minutes, 0) / 60
        ).toFixed(1);
      }),
    };
  }, [data.study_sessions, today]);

  const monthly6 = useMemo(() => {
    const months: string[] = [];
    let cur = getMonthKey(today);
    for (let i = 0; i < 6; i++) {
      months.unshift(cur);
      cur = getPrevMonthKey(cur);
    }
    return {
      labels: months.map((m) => formatMonthLabel(m).split(' ')[0]),
      hours: months.map(
        (m) =>
          +(
            data.study_sessions
              .filter((s) => s.session_date.startsWith(m))
              .reduce((a, s) => a + s.duration_minutes, 0) / 60
          ).toFixed(1)
      ),
      chapters: months.map(
        (m) =>
          data.chapters.filter(
            (c) =>
              c.status === 'Completed' && (c.completed_at || '').startsWith(m)
          ).length
      ),
    };
  }, [data.study_sessions, data.chapters, today]);

  const subjHours = useMemo(() => {
    return {
      labels: data.subjects.map((s) => s.name),
      hours: data.subjects.map(
        (s) =>
          +(
            data.study_sessions
              .filter((ss) => ss.subject_id === s.id)
              .reduce((a, ss) => a + ss.duration_minutes, 0) / 60
          ).toFixed(1)
      ),
      colors: data.subjects.map((s) => s.color),
    };
  }, [data.subjects, data.study_sessions]);

  const heatmapDays = useMemo(() => {
    return Array.from({ length: 84 }, (_, i) => {
      const d = addDays(today, i - 83);
      const mins = data.study_sessions
        .filter((s) => s.session_date === d)
        .reduce((a, s) => a + s.duration_minutes, 0);
      return { date: d, mins };
    });
  }, [data.study_sessions, today]);

  const gridColor = darkMode
    ? 'rgba(148,163,184,0.12)'
    : 'rgba(148,163,184,0.18)';
  const tickColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      {/* Study Consistency Heatmap */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-bold text-base">
              Study Consistency (Last 12 Weeks)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Current Streak: {stats.streak}d · Longest Streak: {stats.longestStreak}d · Active Days: {stats.activeDates.size}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Less</span>
            <span className="w-3 h-3 rounded bg-slate-100 dark:bg-slate-800" />
            <span className="w-3 h-3 rounded bg-indigo-200 dark:bg-indigo-900" />
            <span className="w-3 h-3 rounded bg-indigo-400 dark:bg-indigo-700" />
            <span className="w-3 h-3 rounded bg-indigo-600 dark:bg-indigo-500" />
            <span>More</span>
          </div>
        </div>
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: 'repeat(21, minmax(0, 1fr))' }}
        >
          {heatmapDays.map((h) => {
            const bg =
              h.mins === 0
                ? 'bg-slate-100 dark:bg-slate-800'
                : h.mins < 60
                ? 'bg-indigo-200 dark:bg-indigo-900/70'
                : h.mins < 180
                ? 'bg-indigo-400 dark:bg-indigo-600'
                : 'bg-indigo-600 dark:bg-indigo-400';
            return (
              <div
                key={h.date}
                title={`${formatNiceDate(h.date)}: ${formatDuration(h.mins)}`}
                className={`h-4 rounded-xs ${bg} transition hover:ring-2 ring-indigo-400`}
              />
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">
            Daily Productivity (Last 14 Days)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Hours studied and tasks completed per day
          </p>
          <ChartCanvas
            type="bar"
            data={{
              labels: daily14.labels,
              datasets: [
                {
                  label: 'Hours Studied',
                  data: daily14.hours,
                  backgroundColor: '#4F46E5',
                  borderRadius: 5,
                },
                {
                  label: 'Tasks Done',
                  data: daily14.tasksDone,
                  backgroundColor: '#10B981',
                  borderRadius: 5,
                },
              ],
            }}
            options={{
              plugins: { legend: { labels: { color: tickColor } } },
              scales: {
                y: {
                  beginAtZero: true,
                  grid: { color: gridColor },
                  ticks: { color: tickColor },
                },
                x: { grid: { display: false }, ticks: { color: tickColor } },
              },
            }}
          />
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">
            Subject-wise Total Study Hours
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Time investment distribution across subjects
          </p>
          {data.subjects.length > 0 ? (
            <ChartCanvas
              type="doughnut"
              data={{
                labels: subjHours.labels,
                datasets: [
                  {
                    data: subjHours.hours,
                    backgroundColor: subjHours.colors,
                    borderWidth: 0,
                  },
                ],
              }}
              options={{
                plugins: {
                  legend: { position: 'bottom', labels: { color: tickColor } },
                },
              }}
            />
          ) : (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              No subjects yet
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">
            Weekly Study Trend (Last 8 Weeks)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Total hours logged per week
          </p>
          <ChartCanvas
            type="line"
            data={{
              labels: weekly8.labels,
              datasets: [
                {
                  label: 'Weekly Hours',
                  data: weekly8.hours,
                  borderColor: '#0EA5E9',
                  backgroundColor: 'rgba(14,165,233,0.15)',
                  fill: true,
                  tension: 0.35,
                },
              ],
            }}
            options={{
              plugins: { legend: { display: false } },
              scales: {
                y: {
                  beginAtZero: true,
                  grid: { color: gridColor },
                  ticks: { color: tickColor },
                },
                x: { grid: { display: false }, ticks: { color: tickColor } },
              },
            }}
          />
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-1">
            Monthly Hours & Chapter Completion Trend
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Last 6 months study hours vs chapters completed
          </p>
          <ChartCanvas
            type="bar"
            data={{
              labels: monthly6.labels,
              datasets: [
                {
                  label: 'Hours Studied',
                  data: monthly6.hours,
                  backgroundColor: '#6366F1',
                  borderRadius: 6,
                },
                {
                  label: 'Chapters Completed',
                  data: monthly6.chapters,
                  backgroundColor: '#F59E0B',
                  borderRadius: 6,
                },
              ],
            }}
            options={{
              plugins: { legend: { labels: { color: tickColor } } },
              scales: {
                y: {
                  beginAtZero: true,
                  grid: { color: gridColor },
                  ticks: { color: tickColor },
                },
                x: { grid: { display: false }, ticks: { color: tickColor } },
              },
            }}
          />
        </div>
      </div>
    </div>
  );
}
