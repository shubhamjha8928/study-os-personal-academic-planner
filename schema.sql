-- ============================================================
-- STUDY OS – Supabase PostgreSQL Schema & RLS Policies
-- ============================================================

create extension if not exists "pgcrypto";

-- 1. SUBJECTS
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text not null default '',
  color text not null default '#4F46E5',
  target_hours_weekly numeric(5,2) not null default 10,
  created_at timestamptz not null default now()
);

-- 2. CHAPTERS
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  std text not null default 'Term 1',
  priority text not null default 'Medium' check (priority in ('High', 'Medium', 'Low')),
  status text not null default 'Not Started' check (status in ('Not Started', 'In Progress', 'Completed')),
  target_date date,
  notes text not null default '',
  subtasks jsonb not null default '{
    "lectures": false,
    "concepts": false,
    "notes": false,
    "textbook": false,
    "pyqs": false,
    "revision": false,
    "tests": false
  }'::jsonb,
  completion_pct integer not null default 0 check (completion_pct >= 0 and completion_pct <= 100),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. DAILY TASKS
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_date date not null,
  title text not null,
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  planned_minutes integer not null default 60,
  actual_minutes integer not null default 0,
  priority text not null default 'Medium' check (priority in ('High', 'Medium', 'Low')),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. STUDY SESSIONS (Timer & Manual Logs)
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  session_date date not null,
  duration_minutes integer not null check (duration_minutes > 0),
  mode text not null default 'Stopwatch' check (mode in ('Stopwatch', 'Pomodoro', 'Manual')),
  notes text not null default '',
  started_at timestamptz not null default now()
);

-- 5. REVISIONS
create table if not exists public.revisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  scheduled_date date not null,
  revision_number integer not null default 1,
  focus_notes text not null default '',
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 6. EXAMS & DEADLINES
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  exam_date date not null,
  exam_type text not null default 'Class Test',
  subject_id uuid references public.subjects(id) on delete set null,
  syllabus_notes text not null default '',
  created_at timestamptz not null default now()
);

-- 7. WEEKLY & MONTHLY GOALS
create table if not exists public.planner_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_type text not null check (period_type in ('weekly', 'monthly')),
  period_key text not null,
  target_hours numeric(6,2) not null default 35,
  target_chapters integer not null default 4,
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique(user_id, period_type, period_key)
);

-- INDEXES
create index if not exists idx_chapters_subject on public.chapters(user_id, subject_id);
create index if not exists idx_tasks_date on public.tasks(user_id, task_date);
create index if not exists idx_sessions_date on public.study_sessions(user_id, session_date);
create index if not exists idx_revisions_date on public.revisions(user_id, scheduled_date);
create index if not exists idx_exams_date on public.exams(user_id, exam_date);

-- ENABLE ROW LEVEL SECURITY
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.tasks enable row level security;
alter table public.study_sessions enable row level security;
alter table public.revisions enable row level security;
alter table public.exams enable row level security;
alter table public.planner_goals enable row level security;

-- RLS POLICIES (Strict user isolation)
create policy "Users manage own subjects" on public.subjects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own chapters" on public.chapters
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own tasks" on public.tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own sessions" on public.study_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own revisions" on public.revisions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own exams" on public.exams
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own planner goals" on public.planner_goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
