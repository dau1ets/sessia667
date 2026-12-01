-- QUIZ PWA initial schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  level smallint not null check (level between 1 and 3),
  question_text text not null,
  options jsonb not null,
  correct_answer text not null,
  explanation text not null default ''
);

create table if not exists public.test_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id),
  level smallint not null check (level between 1 and 3),
  mode text not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  score numeric(5,2) check (score between 0 and 100)
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  selected_answer text,
  is_correct boolean not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_question_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  attempts_count integer not null default 0 check (attempts_count >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  wrong_count integer not null default 0 check (wrong_count >= 0),
  last_answered_at timestamptz,
  next_review_at timestamptz,
  status text not null default 'new',
  unique (user_id, question_id)
);

create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  unique (user_id, question_id)
);

create index if not exists questions_subject_level_idx on public.questions(subject_id, level);
create index if not exists attempts_user_created_idx on public.attempts(user_id, created_at desc);
create index if not exists progress_user_review_idx on public.user_question_progress(user_id, next_review_at);

-- Enable RLS on every table.
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;
alter table public.test_sessions enable row level security;
alter table public.user_question_progress enable row level security;
alter table public.favorites enable row level security;

-- Profiles: each account can access only its own profile.
create policy "profile_select_own" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profile_insert_own" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profile_update_own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Subjects/questions are readable by authenticated users. Content writes are reserved for trusted administrators.
create policy "subjects_read_authenticated" on public.subjects for select to authenticated using (true);
create policy "questions_read_authenticated" on public.questions for select to authenticated using (true);

-- User-owned records are isolated by auth.uid().
create policy "attempts_select_own" on public.attempts for select to authenticated using (user_id = (select auth.uid()));
create policy "attempts_insert_own" on public.attempts for insert to authenticated with check (user_id = (select auth.uid()));

create policy "sessions_select_own" on public.test_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy "sessions_insert_own" on public.test_sessions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "sessions_update_own" on public.test_sessions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "progress_select_own" on public.user_question_progress for select to authenticated using (user_id = (select auth.uid()));
create policy "progress_insert_own" on public.user_question_progress for insert to authenticated with check (user_id = (select auth.uid()));
create policy "progress_update_own" on public.user_question_progress for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "favorites_select_own" on public.favorites for select to authenticated using (user_id = (select auth.uid()));
create policy "favorites_insert_own" on public.favorites for insert to authenticated with check (user_id = (select auth.uid()));
create policy "favorites_delete_own" on public.favorites for delete to authenticated using (user_id = (select auth.uid()));

-- Create a profile automatically when a new Auth user registers.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
