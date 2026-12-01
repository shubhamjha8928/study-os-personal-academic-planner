export type StdClass = string;
export type PriorityLevel = 'High' | 'Medium' | 'Low';
export type ChapterStatus = 'Not Started' | 'In Progress' | 'Completed';
export type SessionMode = 'Stopwatch' | 'Pomodoro' | 'Manual';
export type PeriodType = 'weekly' | 'monthly';

export type ActiveTab =
  | 'dashboard'
  | 'subjects'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'timer'
  | 'revisions'
  | 'analytics';

export interface ChapterSubtasks {
  lectures: boolean;
  concepts: boolean;
  notes: boolean;
  textbook: boolean;
  pyqs: boolean;
  revision: boolean;
  tests: boolean;
}

export type SubtaskKey = keyof ChapterSubtasks;

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  code: string;
  color: string;
  target_hours_weekly: number;
  created_at: string;
}

export interface Chapter {
  id: string;
  user_id: string;
  subject_id: string;
  title: string;
  std: StdClass;
  priority: PriorityLevel;
  status: ChapterStatus;
  target_date: string | null;
  notes: string;
  subtasks: ChapterSubtasks;
  completion_pct: number;
  completed_at: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  task_date: string;
  title: string;
  subject_id: string | null;
  chapter_id: string | null;
  planned_minutes: number;
  actual_minutes: number;
  priority: PriorityLevel;
  completed: boolean;
  created_at: string;
}

export interface StudySession {
  id: string;
  user_id: string;
  subject_id: string | null;
  chapter_id: string | null;
  session_date: string;
  duration_minutes: number;
  mode: SessionMode;
  notes: string;
  started_at: string;
}

export interface Revision {
  id: string;
  user_id: string;
  subject_id: string;
  chapter_id: string;
  scheduled_date: string;
  revision_number: number;
  focus_notes: string;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
}

export interface Exam {
  id: string;
  user_id: string;
  title: string;
  exam_date: string;
  exam_type: string;
  subject_id: string | null;
  syllabus_notes: string;
  created_at: string;
}

export interface PlannerGoal {
  id: string;
  user_id: string;
  period_type: PeriodType;
  period_key: string;
  target_hours: number;
  target_chapters: number;
  notes: string;
  created_at?: string;
}

export interface AcademicDataset {
  subjects: Subject[];
  chapters: Chapter[];
  tasks: Task[];
  study_sessions: StudySession[];
  revisions: Revision[];
  exams: Exam[];
  planner_goals: PlannerGoal[];
}

export interface TimerState {
  mode: 'Stopwatch' | 'Pomodoro';
  pomodoroMins: number;
  running: boolean;
  startedAtMs: number | null;
  accumulatedSec: number;
  subjectId: string;
  chapterId: string;
  notes: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export interface AcademicStats {
  today: string;
  weekStart: string;
  weekEnd: string;
  monthPrefix: string;
  totalChapters: number;
  completedChapters: number;
  ongoingChapters: number;
  pendingChapters: number;
  overallPct: number;
  dailyMins: number;
  weeklyMins: number;
  monthlyMins: number;
  totalMins: number;
  streak: number;
  longestStreak: number;
  activeDates: Set<string>;
  dueRevisionsCount: number;
  overdueTasksCount: number;
}
