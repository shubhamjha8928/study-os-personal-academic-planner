import { useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronDown, Edit3, Plus, Trash2 } from 'lucide-react';
import type {
  AcademicDataset,
  Chapter,
  ChapterStatus,
  PriorityLevel,
  StdClass,
  Subject,
  SubtaskKey,
} from '../../types';
import {
  DEFAULT_SUBTASKS,
  PRIORITY_TEXT_STYLES,
  STATUS_TEXT_STYLES,
  SUBJECT_COLORS,
  SUBTASK_DEFS,
  TERM_OPTIONS,
  addDays,
  computeChapterMetrics,
  formatNiceDate,
  todayStr,
} from '../../utils/academic';
import { Modal } from '../Modal';

interface SubjectsChaptersViewProps {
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
  dbDelete: (table: keyof AcademicDataset, id: string) => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function SubjectsChaptersView({
  data,
  subjectMap,
  dbInsert,
  dbUpdate,
  dbDelete,
  showToast,
}: SubjectsChaptersViewProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [stdFilter, setStdFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    table: 'subjects' | 'chapters';
    id: string;
    label: string;
  } | null>(null);

  const [subjModal, setSubjModal] = useState(false);
  const [editingSubj, setEditingSubj] = useState<Subject | null>(null);
  const [subjForm, setSubjForm] = useState({
    name: '',
    code: '',
    color: SUBJECT_COLORS[0],
    target_hours_weekly: 12,
  });

  const [chapModal, setChapModal] = useState(false);
  const [editingChap, setEditingChap] = useState<Chapter | null>(null);
  const [chapForm, setChapForm] = useState<{
    subject_id: string;
    title: string;
    std: StdClass;
    priority: PriorityLevel;
    status: ChapterStatus;
    target_date: string;
    notes: string;
  }>({
    subject_id: '',
    title: '',
    std: 'Term 1',
    priority: 'High',
    status: 'Not Started',
    target_date: '',
    notes: '',
  });

  const openNewSubject = () => {
    setEditingSubj(null);
    setSubjForm({
      name: '',
      code: '',
      color: SUBJECT_COLORS[data.subjects.length % SUBJECT_COLORS.length],
      target_hours_weekly: 12,
    });
    setSubjModal(true);
  };

  const openEditSubject = (s: Subject) => {
    setEditingSubj(s);
    setSubjForm({
      name: s.name,
      code: s.code || '',
      color: s.color,
      target_hours_weekly: s.target_hours_weekly || 10,
    });
    setSubjModal(true);
  };

  const saveSubject = async (e: FormEvent) => {
    e.preventDefault();
    if (!subjForm.name.trim()) return;
    if (editingSubj) {
      await dbUpdate('subjects', editingSubj.id, {
        ...subjForm,
        name: subjForm.name.trim(),
      });
      showToast('Subject updated');
    } else {
      await dbInsert('subjects', {
        ...subjForm,
        name: subjForm.name.trim(),
      });
      showToast('Subject added');
    }
    setSubjModal(false);
  };

  const openNewChapter = (prefSubjectId: string) => {
    const defaultSubj =
      prefSubjectId && prefSubjectId !== 'ALL'
        ? prefSubjectId
        : data.subjects[0]?.id || '';
    if (!defaultSubj) {
      showToast('Add a subject first!', 'error');
      return;
    }
    setEditingChap(null);
    setChapForm({
      subject_id: defaultSubj,
      title: '',
      std: 'Term 1',
      priority: 'High',
      status: 'Not Started',
      target_date: addDays(todayStr(), 14),
      notes: '',
    });
    setChapModal(true);
  };

  const openEditChapter = (c: Chapter) => {
    setEditingChap(c);
    setChapForm({
      subject_id: c.subject_id,
      title: c.title,
      std: c.std || 'Term 1',
      priority: c.priority || 'Medium',
      status: c.status || 'Not Started',
      target_date: c.target_date || '',
      notes: c.notes || '',
    });
    setChapModal(true);
  };

  const saveChapter = async (e: FormEvent) => {
    e.preventDefault();
    if (!chapForm.title.trim() || !chapForm.subject_id) return;
    if (editingChap) {
      await dbUpdate('chapters', editingChap.id, {
        ...chapForm,
        title: chapForm.title.trim(),
        target_date: chapForm.target_date || null,
        completed_at:
          chapForm.status === 'Completed'
            ? editingChap.completed_at || new Date().toISOString()
            : null,
      });
      showToast('Chapter updated');
    } else {
      await dbInsert('chapters', {
        ...chapForm,
        title: chapForm.title.trim(),
        target_date: chapForm.target_date || null,
        subtasks: { ...DEFAULT_SUBTASKS },
        completion_pct: chapForm.status === 'Completed' ? 100 : 0,
        completed_at:
          chapForm.status === 'Completed' ? new Date().toISOString() : null,
      });
      showToast('Chapter added');
    }
    setChapModal(false);
  };

  const toggleSubtask = async (chapter: Chapter, key: SubtaskKey) => {
    const nextSub = {
      ...(chapter.subtasks || DEFAULT_SUBTASKS),
      [key]: !chapter.subtasks?.[key],
    };
    const metrics = computeChapterMetrics(nextSub);
    await dbUpdate('chapters', chapter.id, {
      subtasks: metrics.subtasks,
      completion_pct: metrics.completion_pct,
      status: metrics.status,
      completed_at:
        metrics.status === 'Completed'
          ? chapter.completed_at || new Date().toISOString()
          : null,
    });
  };

  const filteredChapters = useMemo(() => {
    return data.chapters.filter((c) => {
      if (selectedSubjectId !== 'ALL' && c.subject_id !== selectedSubjectId) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (stdFilter !== 'ALL' && c.std !== stdFilter) return false;
      if (search.trim() && !c.title.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [data.chapters, selectedSubjectId, statusFilter, stdFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            Your Subjects & Syllabus
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a subject card to filter chapters, or expand any chapter for its 7-stage study breakdown.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewSubject}
            className="px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Subject
          </button>
          <button
            type="button"
            onClick={() => openNewChapter(selectedSubjectId)}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Chapter
          </button>
        </div>
      </div>

      {/* Subject Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setSelectedSubjectId('ALL')}
          className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
            selectedSubjectId === 'ALL'
              ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            All Subjects
          </div>
          <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {data.chapters.length} Chapters
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {data.chapters.filter((c) => c.status === 'Completed').length} completed
          </div>
        </button>

        {data.subjects.map((subj) => {
          const chs = data.chapters.filter((c) => c.subject_id === subj.id);
          const avgPct = chs.length
            ? Math.round(chs.reduce((a, c) => a + c.completion_pct, 0) / chs.length)
            : 0;
          const active = selectedSubjectId === subj.id;
          return (
            <div
              key={subj.id}
              onClick={() => setSelectedSubjectId(subj.id)}
              className={`p-4 rounded-2xl border cursor-pointer transition-colors ${
                active
                  ? 'border-indigo-600 bg-indigo-50/40 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: subj.color }}
                  />
                  <span className="font-bold text-sm truncate text-slate-900 dark:text-white">
                    {subj.name}
                  </span>
                </div>
                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => openEditSubject(subj)}
                    aria-label={`Edit ${subj.name}`}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({
                        table: 'subjects',
                        id: subj.id,
                        label: `${subj.name} and all its chapters`,
                      })
                    }
                    aria-label={`Delete ${subj.name}`}
                    className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                  {avgPct}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {chs.filter((c) => c.status === 'Completed').length}/{chs.length} ch
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${avgPct}%`, backgroundColor: subj.color }}
                />
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Target: {subj.target_hours_weekly}h / week
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search chapter title..."
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
        />
        <select
          value={stdFilter}
          onChange={(e) => setStdFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
        >
          <option value="ALL">All Terms</option>
          {TERM_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
        >
          <option value="ALL">All Statuses</option>
          <option value="Not Started">Not Started</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {/* Chapters List */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
        {filteredChapters.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            No chapters match your filter. Click &quot;Add Chapter&quot; to create one.
          </div>
        ) : (
          filteredChapters.map((chap) => {
            const subj = subjectMap[chap.subject_id];
            const isOpen = expandedChapterId === chap.id;
            const subtasks = chap.subtasks || DEFAULT_SUBTASKS;
            const doneCount = SUBTASK_DEFS.filter((d) => subtasks[d.key]).length;

            return (
              <div key={chap.id}>
                <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {subj && (
                        <span className="font-bold" style={{ color: subj.color }}>
                          {subj.name}
                        </span>
                      )}
                      {subj && <span aria-hidden="true">·</span>}
                      <span>{chap.std}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${STATUS_TEXT_STYLES[chap.status]}`}>
                        {chap.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${PRIORITY_TEXT_STYLES[chap.priority]}`}>
                        {chap.priority} Priority
                      </span>
                      {chap.target_date && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Due {formatNiceDate(chap.target_date)}</span>
                        </>
                      )}
                    </div>
                    <h4 className="font-bold text-base mt-1 text-slate-900 dark:text-white">
                      {chap.title}
                    </h4>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="w-36">
                      <div className="flex justify-between text-xs font-semibold mb-1 tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">
                          {doneCount}/7 stages
                        </span>
                        <span className="font-mono text-indigo-600 dark:text-indigo-400">
                          {chap.completion_pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            chap.completion_pct === 100 ? 'bg-emerald-500' : 'bg-indigo-600'
                          }`}
                          style={{ width: `${chap.completion_pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setExpandedChapterId(isOpen ? null : chap.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                          isOpen
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        Breakdown
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditChapter(chap)}
                        aria-label={`Edit ${chap.title}`}
                        className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            table: 'chapters',
                            id: chap.id,
                            label: chap.title,
                          })
                        }
                        aria-label={`Delete ${chap.title}`}
                        className="p-2 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-4">
                    <div>
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                        7-Stage Study Breakdown (auto-calculates completion %)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                        {SUBTASK_DEFS.map((st) => {
                          const checked = Boolean(subtasks[st.key]);
                          return (
                            <button
                              key={st.key}
                              type="button"
                              onClick={() => toggleSubtask(chap, st.key)}
                              className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 cursor-pointer ${
                                checked
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  checked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
                              </span>
                              <span className="text-xs font-semibold leading-tight">
                                {st.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        Chapter Notes & Formulas
                      </label>
                      <textarea
                        rows={2}
                        value={chap.notes || ''}
                        onChange={(e) =>
                          dbUpdate('chapters', chap.id, { notes: e.target.value })
                        }
                        placeholder="Write key formulas, important definitions, or textbook page refs..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Subject Modal */}
      <Modal
        open={subjModal}
        onClose={() => setSubjModal(false)}
        title={editingSubj ? 'Edit Subject' : 'Add New Subject'}
      >
        <form onSubmit={saveSubject} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold mb-1.5">Subject Name</label>
              <input
                required
                value={subjForm.name}
                onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
                placeholder="e.g., Physics"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Short Code</label>
              <input
                value={subjForm.code}
                onChange={(e) =>
                  setSubjForm({ ...subjForm, code: e.target.value.toUpperCase() })
                }
                placeholder="PHY"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Weekly Study Target (Hours)
            </label>
            <input
              type="number"
              min="1"
              max="80"
              step="0.5"
              value={subjForm.target_hours_weekly}
              onChange={(e) =>
                setSubjForm({ ...subjForm, target_hours_weekly: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-2">Theme Color</label>
            <div className="flex items-center gap-2.5">
              {SUBJECT_COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setSubjForm({ ...subjForm, color: c })}
                  aria-label={`Select color ${c}`}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                    subjForm.color === c
                      ? 'border-slate-900 dark:border-white scale-110'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSubjModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              Save Subject
            </button>
          </div>
        </form>
      </Modal>

      {/* Chapter Modal */}
      <Modal
        open={chapModal}
        onClose={() => setChapModal(false)}
        title={editingChap ? 'Edit Chapter' : 'Add New Chapter'}
      >
        <form onSubmit={saveChapter} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Subject</label>
            <select
              required
              value={chapForm.subject_id}
              onChange={(e) => setChapForm({ ...chapForm, subject_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Chapter Title</label>
            <input
              required
              value={chapForm.title}
              onChange={(e) => setChapForm({ ...chapForm, title: e.target.value })}
              placeholder="e.g., Linear Equations"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Term / Unit</label>
              <select
                value={chapForm.std}
                onChange={(e) =>
                  setChapForm({ ...chapForm, std: e.target.value as StdClass })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {TERM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Priority</label>
              <select
                value={chapForm.priority}
                onChange={(e) =>
                  setChapForm({
                    ...chapForm,
                    priority: e.target.value as PriorityLevel,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Status</label>
              <select
                value={chapForm.status}
                onChange={(e) =>
                  setChapForm({
                    ...chapForm,
                    status: e.target.value as ChapterStatus,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option>Not Started</option>
                <option>In Progress</option>
                <option>Completed</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Target Completion Date
            </label>
            <input
              type="date"
              value={chapForm.target_date}
              onChange={(e) => setChapForm({ ...chapForm, target_date: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Notes</label>
            <textarea
              rows={3}
              value={chapForm.notes}
              onChange={(e) => setChapForm({ ...chapForm, notes: e.target.value })}
              placeholder="Key concepts, textbook exercises, practice notes..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setChapModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              Save Chapter
            </button>
          </div>
        </form>
      </Modal>

      {/* Safe Delete Confirmation Modal (replaces native confirm) */}
      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="Confirm Deletion"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to delete{' '}
            <span className="font-bold text-slate-900 dark:text-white">
              {pendingDelete?.label}
            </span>
            ? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingDelete) {
                  dbDelete(pendingDelete.table, pendingDelete.id);
                  if (pendingDelete.table === 'subjects' && selectedSubjectId === pendingDelete.id) {
                    setSelectedSubjectId('ALL');
                  }
                  showToast('Deleted successfully');
                  setPendingDelete(null);
                }
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 cursor-pointer"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
