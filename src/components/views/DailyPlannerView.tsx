import { useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import type {
  AcademicDataset,
  Chapter,
  PriorityLevel,
  Subject,
} from '../../types';
import {
  PRIORITY_TEXT_STYLES,
  addDays,
  formatDuration,
  formatNiceDate,
  formatShortDate,
  todayStr,
} from '../../utils/academic';

interface DailyPlannerViewProps {
  data: AcademicDataset;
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
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function DailyPlannerView({
  data,
  subjectMap,
  chapterMap,
  dbInsert,
  dbUpdate,
  dbDelete,
  showToast,
}: DailyPlannerViewProps) {
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [form, setForm] = useState<{
    title: string;
    subject_id: string;
    chapter_id: string;
    planned_minutes: number;
    priority: PriorityLevel;
  }>({
    title: '',
    subject_id: '',
    chapter_id: '',
    planned_minutes: 60,
    priority: 'High',
  });
  const [rescheduleDates, setRescheduleDates] = useState<Record<string, string>>({});

  const dayTasks = useMemo(
    () => data.tasks.filter((t) => t.task_date === selectedDate),
    [data.tasks, selectedDate]
  );

  const pendingBacklog = useMemo(
    () =>
      data.tasks
        .filter((t) => !t.completed && t.task_date < todayStr())
        .sort((a, b) => a.task_date.localeCompare(b.task_date)),
    [data.tasks]
  );

  const availableChapters = useMemo(
    () =>
      data.chapters.filter(
        (c) => !form.subject_id || c.subject_id === form.subject_id
      ),
    [data.chapters, form.subject_id]
  );

  const addTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    await dbInsert('tasks', {
      task_date: selectedDate,
      title: form.title.trim(),
      subject_id: form.subject_id || null,
      chapter_id: form.chapter_id || null,
      planned_minutes: Number(form.planned_minutes) || 60,
      actual_minutes: 0,
      priority: form.priority,
      completed: false,
    });
    setForm((prev) => ({ ...prev, title: '' }));
    showToast(`Task added to ${formatNiceDate(selectedDate)}`);
  };

  const rescheduleTask = async (taskId: string, newDate: string) => {
    await dbUpdate('tasks', taskId, { task_date: newDate });
    showToast(`Task rescheduled to ${formatNiceDate(newDate)}`);
  };

  const rescheduleAllOverdue = async () => {
    const today = todayStr();
    await Promise.all(
      pendingBacklog.map((t) => dbUpdate('tasks', t.id, { task_date: today }))
    );
    showToast(`Moved ${pendingBacklog.length} overdue tasks to Today`);
  };

  const plannedTotal = dayTasks.reduce((a, t) => a + (t.planned_minutes || 0), 0);
  const actualTotal = dayTasks.reduce((a, t) => a + (t.actual_minutes || 0), 0);
  const completedCount = dayTasks.filter((t) => t.completed).length;

  return (
    <div className="space-y-6">
      {/* Date Navigator + Summary */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            aria-label="Previous day"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold"
          />
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            aria-label="Next day"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayStr())}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-6 text-sm tabular-nums">
          <div>
            <span className="text-slate-500 dark:text-slate-400 text-xs block">Tasks</span>
            <span className="font-bold font-mono">
              {completedCount}/{dayTasks.length}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 text-xs block">Planned</span>
            <span className="font-bold font-mono">{formatDuration(plannedTotal)}</span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 text-xs block">Actual</span>
            <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {formatDuration(actualTotal)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Add Task + Day Task List */}
        <div className="lg:col-span-8 space-y-5">
          <form
            onSubmit={addTask}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Plan Task for {formatNiceDate(selectedDate)}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="What will you study? (e.g., Maths Chapter 3 Practice)"
                className="sm:col-span-6 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
              <select
                value={form.subject_id}
                onChange={(e) =>
                  setForm({ ...form, subject_id: e.target.value, chapter_id: '' })
                }
                className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="">Subject (Optional)</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={form.chapter_id}
                onChange={(e) => setForm({ ...form, chapter_id: e.target.value })}
                className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="">Chapter (Optional)</option>
                {availableChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Planned (min):
                  </span>
                  <input
                    type="number"
                    min="5"
                    max="600"
                    step="5"
                    value={form.planned_minutes}
                    onChange={(e) =>
                      setForm({ ...form, planned_minutes: Number(e.target.value) })
                    }
                    className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono"
                  />
                </div>
                <select
                  value={form.priority}
                  onChange={(e) =>
                    setForm({ ...form, priority: e.target.value as PriorityLevel })
                  }
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Task
              </button>
            </div>
          </form>

          {/* Tasks for Selected Date */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
            {dayTasks.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                No tasks scheduled for {formatNiceDate(selectedDate)}.
              </div>
            ) : (
              dayTasks.map((task) => {
                const subj = task.subject_id ? subjectMap[task.subject_id] : undefined;
                const chap = task.chapter_id ? chapterMap[task.chapter_id] : undefined;
                return (
                  <div
                    key={task.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      task.completed ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          dbUpdate('tasks', task.id, {
                            completed: !task.completed,
                            actual_minutes:
                              !task.completed && !task.actual_minutes
                                ? task.planned_minutes
                                : task.actual_minutes,
                          })
                        }
                        aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                          task.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {task.completed && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`font-semibold text-sm ${
                            task.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-white'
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
                          {chap && <span>{chap.title}</span>}
                          {(subj || chap) && <span aria-hidden="true">·</span>}
                          <span className={`font-semibold ${PRIORITY_TEXT_STYLES[task.priority]}`}>
                            {task.priority}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Plan:{' '}
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                          {task.planned_minutes}m
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Actual:</span>
                        <input
                          type="number"
                          min="0"
                          max="720"
                          value={task.actual_minutes || 0}
                          onChange={(e) =>
                            dbUpdate('tasks', task.id, {
                              actual_minutes: Number(e.target.value) || 0,
                            })
                          }
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono text-xs text-center tabular-nums"
                        />
                        <span className="text-slate-400">m</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => rescheduleTask(task.id, addDays(selectedDate, 1))}
                        title="Move to next day"
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        +1d
                      </button>
                      <button
                        type="button"
                        onClick={() => dbDelete('tasks', task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Unfinished Backlog */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 h-fit space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Unfinished Backlog
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {pendingBacklog.length} incomplete past tasks
              </p>
            </div>
            {pendingBacklog.length > 0 && (
              <button
                type="button"
                onClick={rescheduleAllOverdue}
                className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-200 dark:hover:bg-amber-900/60 whitespace-nowrap cursor-pointer"
              >
                Move All to Today
              </button>
            )}
          </div>

          {pendingBacklog.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Zero unfinished overdue tasks. Great discipline!
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
              {pendingBacklog.map((task) => {
                const subj = task.subject_id ? subjectMap[task.subject_id] : undefined;
                const chosenDate = rescheduleDates[task.id] || todayStr();
                return (
                  <div key={task.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {task.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Due{' '}
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            {formatShortDate(task.task_date)}
                          </span>
                          {subj ? ` · ${subj.code || subj.name}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => dbDelete('tasks', task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={chosenDate}
                        onChange={(e) =>
                          setRescheduleDates({
                            ...rescheduleDates,
                            [task.id]: e.target.value,
                          })
                        }
                        className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => rescheduleTask(task.id, chosenDate)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
                      >
                        Reschedule
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
