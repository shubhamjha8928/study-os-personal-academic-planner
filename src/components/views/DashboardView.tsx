import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Check, Flame, Plus, Target, Timer, Trash2 } from 'lucide-react';
import type {
  AcademicDataset,
  AcademicStats,
  ActiveTab,
  Chapter,
  Exam,
  Subject,
  Task,
} from '../../types';
import {
  PRIORITY_TEXT_STYLES,
  addDays,
  diffDays,
  formatDuration,
  formatNiceDate,
  todayStr,
} from '../../utils/academic';
import { ChartCanvas } from '../ChartCanvas';
import { Modal } from '../Modal';

interface DashboardViewProps {
  data: AcademicDataset;
  stats: AcademicStats;
  subjectMap: Record<string, Subject>;
  chapterMap: Record<string, Chapter>;
  dbInsert: <T extends keyof AcademicDataset>(
    table: T,
    record: Partial<AcademicDataset[T][number]>
  ) => Promise<AcademicDataset[T][number]>;
  dbUpdate: <T extends keyof AcademicDataset>(
    table: T,
    id: string,
    patch: Partial<AcademicDataset[T][number]>
  ) => Promise<void>;
  dbDelete: (table: keyof AcademicDataset, id: string) => Promise<void>;
  setActiveTab: (tab: ActiveTab) => void;
  darkMode: boolean;
}

export function DashboardView({
  data,
  stats,
  subjectMap,
  chapterMap,
  dbInsert,
  dbUpdate,
  dbDelete,
  setActiveTab,
  darkMode,
}: DashboardViewProps) {
  const [examModal, setExamModal] = useState(false);
  const [examForm, setExamForm] = useState({
    title: '',
    exam_date: addDays(todayStr(), 14),
    exam_type: 'Class Test',
    subject_id: '',
    syllabus_notes: '',
  });

  const todayTasks = useMemo(
    () => data.tasks.filter((t) => t.task_date === stats.today),
    [data.tasks, stats.today]
  );

  const upcomingExams = useMemo(
    () =>
      [...data.exams]
        .filter((e) => e.exam_date >= stats.today)
        .sort((a, b) => a.exam_date.localeCompare(b.exam_date)),
    [data.exams, stats.today]
  );

  const subjectChartData = useMemo(() => {
    const labels = data.subjects.map((s) => s.name);
    const pcts = data.subjects.map((s) => {
      const chs = data.chapters.filter((c) => c.subject_id === s.id);
      return chs.length
        ? Math.round(chs.reduce((a, c) => a + c.completion_pct, 0) / chs.length)
        : 0;
    });
    const colors = data.subjects.map((s) => s.color);
    return {
      labels,
      datasets: [
        {
          label: 'Syllabus Completion %',
          data: pcts,
          backgroundColor: colors,
          borderRadius: 6,
          maxBarThickness: 44,
        },
      ],
    };
  }, [data.subjects, data.chapters]);

  const chartOptions = useMemo(
    () => ({
      plugins: { legend: { display: false } },
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          grid: {
            color: darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.18)',
          },
          ticks: {
            color: darkMode ? '#94a3b8' : '#64748b',
            callback: (v: string | number) => `${v}%`,
          },
        },
        x: {
          grid: { display: false },
          ticks: {
            color: darkMode ? '#cbd5e1' : '#334155',
            font: { weight: 600 },
          },
        },
      },
    }),
    [darkMode]
  );

  const saveExam = async (e: FormEvent) => {
    e.preventDefault();
    if (!examForm.title.trim()) return;
    await dbInsert('exams', {
      ...examForm,
      title: examForm.title.trim(),
      subject_id: examForm.subject_id || null,
    } as Partial<Exam>);
    setExamForm({
      title: '',
      exam_date: addDays(todayStr(), 14),
      exam_type: 'Class Test',
      subject_id: '',
      syllabus_notes: '',
    });
    setExamModal(false);
  };

  const toggleTask = (task: Task) => {
    dbUpdate('tasks', task.id, {
      completed: !task.completed,
      actual_minutes:
        !task.completed && !task.actual_minutes
          ? task.planned_minutes
          : task.actual_minutes,
    });
  };

  return (
    <div className="space-y-6">
      {data.subjects.length === 0 && (
        <div className="p-6 rounded-2xl bg-indigo-600 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-lg text-balance">
              Welcome to your Academic Command Center
            </h3>
            <p className="text-sm text-indigo-100 mt-1">
              Add your subjects and chapters to start tracking your study progress, daily tasks, and revisions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className="px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-semibold text-sm hover:bg-indigo-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add Your First Subject
          </button>
        </div>
      )}

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Overall Syllabus
            </span>
            <Target className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
              {stats.overallPct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {data.subjects.length} subjects · {stats.totalChapters} chapters
            </span>
          </div>
          <div className="mt-3.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${stats.overallPct}%` }}
            />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Chapter Breakdown
            </span>
            <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800 text-center">
            <div className="px-2">
              <div className="text-xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats.completedChapters}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Completed
              </div>
            </div>
            <div className="px-2">
              <div className="text-xl font-extrabold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                {stats.ongoingChapters}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ongoing
              </div>
            </div>
            <div className="px-2">
              <div className="text-xl font-extrabold font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {stats.pendingChapters}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pending
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Study Hours
            </span>
            <Timer className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-3 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Today</span>
              <span className="font-bold font-mono tabular-nums">
                {formatDuration(stats.dailyMins)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">This Week</span>
              <span className="font-bold font-mono tabular-nums">
                {formatDuration(stats.weeklyMins)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">This Month</span>
              <span className="font-bold font-mono tabular-nums">
                {formatDuration(stats.monthlyMins)}
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Consistency & Revisions
            </span>
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold font-mono tabular-nums text-amber-600 dark:text-amber-400">
              {stats.streak}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              days streak · Best {stats.longestStreak}d
            </span>
          </div>
          <div className="mt-3.5 flex items-center justify-between text-xs gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('revisions')}
              className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline whitespace-nowrap cursor-pointer"
            >
              {stats.dueRevisionsCount} revisions due
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timer')}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Timer
            </button>
          </div>
        </div>
      </div>

      {/* Middle Row: Today's Tasks + Subject Progress Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="flex items-center justify-between mb-4 gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Today&apos;s Tasks
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {todayTasks.filter((t) => t.completed).length} of {todayTasks.length} completed
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Daily Planner <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {todayTasks.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No tasks scheduled for today. Add tasks in the Daily Planner.
              </div>
            ) : (
              todayTasks.map((task) => {
                const subj = task.subject_id ? subjectMap[task.subject_id] : undefined;
                const chap = task.chapter_id ? chapterMap[task.chapter_id] : undefined;
                return (
                  <div
                    key={task.id}
                    className={`py-3 flex items-start gap-3 transition-opacity ${
                      task.completed ? 'opacity-65' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTask(task)}
                      aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        task.completed
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 hover:border-indigo-500'
                      }`}
                    >
                      {task.completed && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-sm font-semibold ${
                          task.completed
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {subj && (
                          <span className="font-semibold" style={{ color: subj.color }}>
                            {subj.name}
                          </span>
                        )}
                        {subj && chap && <span aria-hidden="true">·</span>}
                        {chap && <span className="truncate max-w-[180px]">{chap.title}</span>}
                        {(subj || chap) && <span aria-hidden="true">·</span>}
                        <span className="font-mono tabular-nums">
                          {formatDuration(task.planned_minutes)}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        PRIORITY_TEXT_STYLES[task.priority]
                      }`}
                    >
                      {task.priority}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-6 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4 gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Subject-wise Syllabus Progress
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Average completion percentage across chapters
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('subjects')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Subjects
            </button>
          </div>
          {data.subjects.length > 0 ? (
            <ChartCanvas
              type="bar"
              data={subjectChartData}
              options={chartOptions}
              height={240}
            />
          ) : (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              Add subjects to view progress charts
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Exams & Deadlines */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between mb-4 gap-3">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Upcoming Exams & Deadlines
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track class tests, quizzes, assignments, and exam dates
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExamModal(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Exam / Deadline
          </button>
        </div>

        {upcomingExams.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">
            No upcoming exams or deadlines added yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {upcomingExams.map((ex) => {
              const daysLeft = diffDays(stats.today, ex.exam_date);
              const subj = ex.subject_id ? subjectMap[ex.subject_id] : undefined;
              return (
                <div
                  key={ex.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {ex.exam_type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatNiceDate(ex.exam_date)}</span>
                      {subj && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{subj.code || subj.name}</span>
                        </>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {ex.title}
                    </h4>
                    {ex.syllabus_notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {ex.syllabus_notes}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span
                      className={`font-mono tabular-nums text-sm font-bold ${
                        daysLeft <= 7
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {daysLeft === 0 ? 'Today' : `${daysLeft}d left`}
                    </span>
                    <button
                      type="button"
                      onClick={() => dbDelete('exams', ex.id)}
                      aria-label={`Delete ${ex.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={examModal} onClose={() => setExamModal(false)} title="Add Exam or Deadline">
        <form onSubmit={saveExam} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Exam / Milestone Title
            </label>
            <input
              required
              value={examForm.title}
              onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
              placeholder="e.g., Mid-Term Maths Test"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Date
              </label>
              <input
                type="date"
                required
                value={examForm.exam_date}
                onChange={(e) => setExamForm({ ...examForm, exam_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Type
              </label>
              <select
                value={examForm.exam_type}
                onChange={(e) => setExamForm({ ...examForm, exam_type: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option>Class Test</option>
                <option>Quiz</option>
                <option>Mid-Term</option>
                <option>Final Exam</option>
                <option>Assignment</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Subject (Optional)
            </label>
            <select
              value={examForm.subject_id}
              onChange={(e) => setExamForm({ ...examForm, subject_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="">All Subjects / Combined</option>
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Syllabus / Notes
            </label>
            <textarea
              rows={2}
              value={examForm.syllabus_notes}
              onChange={(e) => setExamForm({ ...examForm, syllabus_notes: e.target.value })}
              placeholder="Chapters included..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExamModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              Save Exam
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
