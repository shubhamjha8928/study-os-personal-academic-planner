import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { AcademicDataset, Chapter, Revision, Subject } from '../../types';
import { addDays, formatNiceDate, formatShortDate, todayStr } from '../../utils/academic';

interface RevisionsViewProps {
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

export function RevisionsView({
  data,
  subjectMap,
  chapterMap,
  dbInsert,
  dbUpdate,
  dbDelete,
  showToast,
}: RevisionsViewProps) {
  const today = todayStr();
  const [form, setForm] = useState({
    subject_id: '',
    chapter_id: '',
    scheduled_date: addDays(today, 3),
    revision_number: 1,
    focus_notes: '',
  });

  const availChaps = data.chapters.filter(
    (c) => !form.subject_id || c.subject_id === form.subject_id
  );

  const scheduleRevision = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.subject_id || !form.chapter_id) {
      showToast('Select both Subject and Chapter', 'error');
      return;
    }
    await dbInsert('revisions', {
      ...form,
      revision_number: Number(form.revision_number) || 1,
      completed: false,
      completed_at: null,
    });
    setForm((prev) => ({ ...prev, focus_notes: '' }));
    showToast('Revision scheduled!');
  };

  const markComplete = async (rev: Revision, scheduleNextDays: number | null = null) => {
    await dbUpdate('revisions', rev.id, {
      completed: true,
      completed_at: new Date().toISOString(),
    });
    if (scheduleNextDays) {
      await dbInsert('revisions', {
        subject_id: rev.subject_id,
        chapter_id: rev.chapter_id,
        scheduled_date: addDays(today, scheduleNextDays),
        revision_number: (rev.revision_number || 1) + 1,
        focus_notes: rev.focus_notes || '',
        completed: false,
        completed_at: null,
      });
      showToast(`Completed! Next revision scheduled in ${scheduleNextDays} days.`);
    } else {
      showToast('Revision marked complete!');
    }
  };

  const upcoming = data.revisions
    .filter((r) => !r.completed)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const history = data.revisions
    .filter((r) => r.completed)
    .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Schedule Form */}
      <form
        onSubmit={scheduleRevision}
        className="lg:col-span-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 h-fit space-y-4"
      >
        <div>
          <h3 className="font-bold text-base">Schedule Chapter Revision</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Spaced repetition helps you remember key concepts before exams
          </p>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5">Subject</label>
          <select
            required
            value={form.subject_id}
            onChange={(e) =>
              setForm({ ...form, subject_id: e.target.value, chapter_id: '' })
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="">Select Subject</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5">Chapter</label>
          <select
            required
            value={form.chapter_id}
            onChange={(e) => setForm({ ...form, chapter_id: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="">Select Chapter</option>
            {availChaps.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5">Revision Date</label>
          <input
            type="date"
            required
            value={form.scheduled_date}
            onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[1, 3, 7, 14, 30].map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => setForm({ ...form, scheduled_date: addDays(today, d) })}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-950 cursor-pointer"
              >
                +{d}d
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5">Revision #</label>
          <input
            type="number"
            min="1"
            max="20"
            value={form.revision_number}
            onChange={(e) =>
              setForm({ ...form, revision_number: Number(e.target.value) })
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5">
            Focus Areas / Notes
          </label>
          <textarea
            rows={2}
            value={form.focus_notes}
            onChange={(e) => setForm({ ...form, focus_notes: e.target.value })}
            placeholder="Key concepts, formulas, definitions..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
          />
        </div>
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
        >
          Schedule Revision
        </button>
      </form>

      {/* Upcoming & History */}
      <div className="lg:col-span-8 space-y-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-4 tabular-nums">
            Upcoming & Due Revisions ({upcoming.length})
          </h3>
          {upcoming.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">
              No pending revisions scheduled.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {upcoming.map((rev) => {
                const subj = subjectMap[rev.subject_id];
                const chap = chapterMap[rev.chapter_id];
                const isOverdue = rev.scheduled_date < today;
                const isDueToday = rev.scheduled_date === today;
                return (
                  <div
                    key={rev.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                        {subj && (
                          <span className="font-bold" style={{ color: subj.color }}>
                            {subj.name}
                          </span>
                        )}
                        {subj && <span aria-hidden="true">·</span>}
                        <span className="font-mono font-semibold">
                          Rev #{rev.revision_number}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            isOverdue
                              ? 'text-rose-600 dark:text-rose-400'
                              : isDueToday
                              ? 'text-amber-600 dark:text-amber-400'
                              : ''
                          }`}
                        >
                          {isOverdue
                            ? 'Overdue: '
                            : isDueToday
                            ? 'Due Today: '
                            : ''}
                          {formatNiceDate(rev.scheduled_date)}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm mt-0.5 text-slate-900 dark:text-white">
                        {chap?.title || 'Deleted Chapter'}
                      </h4>
                      {rev.focus_notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {rev.focus_notes}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => markComplete(rev)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 whitespace-nowrap cursor-pointer"
                      >
                        Mark Done
                      </button>
                      <button
                        type="button"
                        onClick={() => markComplete(rev, 7)}
                        className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950 whitespace-nowrap cursor-pointer"
                      >
                        Done & +7d
                      </button>
                      <button
                        type="button"
                        onClick={() => dbDelete('revisions', rev.id)}
                        aria-label="Delete revision"
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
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

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-4 tabular-nums">
            Revision History ({history.length})
          </h3>
          {history.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">
              Completed revisions will appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {history.map((rev) => (
                <div
                  key={rev.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {chapterMap[rev.chapter_id]?.title || 'Chapter'}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 ml-2">
                      {subjectMap[rev.subject_id]?.name} · Rev #{rev.revision_number}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      Completed{' '}
                      {rev.completed_at
                        ? formatShortDate(rev.completed_at.slice(0, 10))
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => dbDelete('revisions', rev.id)}
                      aria-label="Delete revision record"
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
