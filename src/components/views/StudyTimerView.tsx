import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { Pause, Play, Square, Trash2 } from 'lucide-react';
import type {
  AcademicDataset,
  AcademicStats,
  Chapter,
  Subject,
  TimerState,
} from '../../types';
import { formatClock, formatDuration, formatNiceDate, todayStr } from '../../utils/academic';

interface StudyTimerViewProps {
  data: AcademicDataset;
  stats: AcademicStats;
  subjectMap: Record<string, Subject>;
  chapterMap: Record<string, Chapter>;
  timer: TimerState;
  setTimer: Dispatch<SetStateAction<TimerState>>;
  elapsedSeconds: number;
  displaySeconds: number;
  finishAndSaveTimer: (autoEnded?: boolean) => Promise<void>;
  dbInsert: <T extends keyof AcademicDataset>(
    table: T,
    record: Partial<AcademicDataset[T][number]>
  ) => Promise<AcademicDataset[T][number]>;
  dbDelete: (table: keyof AcademicDataset, id: string) => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function StudyTimerView({
  data,
  stats,
  subjectMap,
  chapterMap,
  timer,
  setTimer,
  elapsedSeconds,
  displaySeconds,
  finishAndSaveTimer,
  dbInsert,
  dbDelete,
  showToast,
}: StudyTimerViewProps) {
  const [manual, setManual] = useState({
    subject_id: '',
    chapter_id: '',
    session_date: todayStr(),
    duration_minutes: 45,
    notes: '',
  });

  const availTimerChaps = data.chapters.filter(
    (c) => !timer.subjectId || c.subject_id === timer.subjectId
  );
  const availManualChaps = data.chapters.filter(
    (c) => !manual.subject_id || c.subject_id === manual.subject_id
  );

  const startTimer = () => {
    setTimer((prev) => ({ ...prev, running: true, startedAtMs: Date.now() }));
  };

  const pauseTimer = () => {
    const extra =
      timer.running && timer.startedAtMs
        ? Math.floor((Date.now() - timer.startedAtMs) / 1000)
        : 0;
    setTimer((prev) => ({
      ...prev,
      running: false,
      startedAtMs: null,
      accumulatedSec: prev.accumulatedSec + extra,
    }));
  };

  const resetTimer = () => {
    setTimer((prev) => ({
      ...prev,
      running: false,
      startedAtMs: null,
      accumulatedSec: 0,
    }));
  };

  const saveManual = async (e: FormEvent) => {
    e.preventDefault();
    const mins = Number(manual.duration_minutes);
    if (!mins || mins <= 0) return;
    await dbInsert('study_sessions', {
      subject_id: manual.subject_id || null,
      chapter_id: manual.chapter_id || null,
      session_date: manual.session_date,
      duration_minutes: mins,
      mode: 'Manual',
      notes: manual.notes.trim() || 'Manual study log',
      started_at: new Date().toISOString(),
    });
    setManual((prev) => ({ ...prev, notes: '' }));
    showToast(`Logged ${formatDuration(mins)}!`);
  };

  const recentSessions = [...data.study_sessions].sort((a, b) =>
    (b.session_date + b.started_at).localeCompare(a.session_date + a.started_at)
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Timer Card */}
        <div className="lg:col-span-7 p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center text-center">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-6">
            {(['Stopwatch', 'Pomodoro'] as const).map((m) => (
              <button
                type="button"
                key={m}
                disabled={timer.running || elapsedSeconds > 0}
                onClick={() => setTimer((prev) => ({ ...prev, mode: m }))}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  timer.mode === m
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-xs'
                    : 'text-slate-500 disabled:opacity-50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {timer.mode === 'Pomodoro' && !timer.running && elapsedSeconds === 0 && (
            <div className="flex items-center gap-2 mb-4">
              {[25, 50, 90].map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setTimer((prev) => ({ ...prev, pomodoroMins: m }))}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    timer.pomodoroMins === m
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          )}

          {/* Clock Display */}
          <div className="my-3 px-8 py-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-5xl sm:text-6xl font-mono font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white">
              {formatClock(displaySeconds)}
            </div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-2">
              {timer.running
                ? 'Focus Session Active'
                : elapsedSeconds > 0
                ? 'Session Paused'
                : 'Ready to Study'}
            </div>
          </div>

          {/* Subject & Chapter Selectors */}
          <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
            <select
              value={timer.subjectId}
              onChange={(e) =>
                setTimer((prev) => ({
                  ...prev,
                  subjectId: e.target.value,
                  chapterId: '',
                }))
              }
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="">Select Subject (Optional)</option>
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={timer.chapterId}
              onChange={(e) =>
                setTimer((prev) => ({ ...prev, chapterId: e.target.value }))
              }
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="">Select Chapter (Optional)</option>
              {availTimerChaps.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <input
            value={timer.notes}
            onChange={(e) => setTimer((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Session goal / notes (e.g., Chapter reading & exercises)..."
            className="w-full max-w-md mt-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
          />

          <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            {!timer.running ? (
              <button
                type="button"
                onClick={startTimer}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4" /> {elapsedSeconds > 0 ? 'Resume' : 'Start Timer'}
              </button>
            ) : (
              <button
                type="button"
                onClick={pauseTimer}
                className="px-6 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm hover:bg-amber-700 flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Pause className="w-4 h-4" /> Pause
              </button>
            )}

            {elapsedSeconds > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => finishAndSaveTimer(false)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-4 h-4" /> Stop & Save Session
                </button>
                <button
                  type="button"
                  onClick={resetTimer}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  Discard
                </button>
              </>
            )}
          </div>
        </div>

        {/* Right: Totals + Manual Entry */}
        <div className="lg:col-span-5 space-y-5">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="font-bold text-sm mb-3">Total Study Hours</h3>
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Today</div>
                <div className="text-xl font-extrabold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                  {formatDuration(stats.dailyMins)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">This Week</div>
                <div className="text-xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatDuration(stats.weeklyMins)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">This Month</div>
                <div className="text-xl font-extrabold font-mono tabular-nums text-sky-600 dark:text-sky-400">
                  {formatDuration(stats.monthlyMins)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">All-Time</div>
                <div className="text-xl font-extrabold font-mono tabular-nums">
                  {formatDuration(stats.totalMins)}
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={saveManual}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h3 className="font-bold text-sm">Log Offline Study Session</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={manual.subject_id}
                onChange={(e) =>
                  setManual({ ...manual, subject_id: e.target.value, chapter_id: '' })
                }
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="">Subject</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={manual.chapter_id}
                onChange={(e) => setManual({ ...manual, chapter_id: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="">Chapter</option>
                {availManualChaps.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={manual.session_date}
                onChange={(e) => setManual({ ...manual, session_date: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <input
                type="number"
                min="1"
                max="720"
                value={manual.duration_minutes}
                onChange={(e) =>
                  setManual({ ...manual, duration_minutes: Number(e.target.value) })
                }
                placeholder="Minutes"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono tabular-nums"
              />
            </div>
            <input
              value={manual.notes}
              onChange={(e) => setManual({ ...manual, notes: e.target.value })}
              placeholder="Notes (optional)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              Add Manual Session
            </button>
          </form>
        </div>
      </div>

      {/* Session History */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <h3 className="font-bold text-base mb-4">Recent Study Sessions</h3>
        {recentSessions.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-6">
            No study sessions recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {recentSessions.slice(0, 20).map((s) => {
              const subj = s.subject_id ? subjectMap[s.subject_id] : undefined;
              const chap = s.chapter_id ? chapterMap[s.chapter_id] : undefined;
              return (
                <div
                  key={s.id}
                  className="py-3 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="font-bold" style={{ color: subj?.color }}>
                        {subj?.name || 'General Study'}
                      </span>
                      {chap && (
                        <>
                          <span aria-hidden="true" className="text-slate-400">
                            ·
                          </span>
                          <span className="text-slate-600 dark:text-slate-300 truncate">
                            {chap.title}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {s.mode}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatNiceDate(s.session_date)}
                      {s.notes ? ` · ${s.notes}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                      {formatDuration(s.duration_minutes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => dbDelete('study_sessions', s.id)}
                      aria-label="Delete session"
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
    </div>
  );
}
