-- Nyaya AI: 001_nyaya_schema.sql
-- Core PostgreSQL schema for Supabase (Auth-linked profiles, academic & judicial tables)

create extension if not exists "pgcrypto";

-- 1. UNIVERSITIES
create table if not exists public.universities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_code text,
  city text,
  state text,
  domain text,
  is_verified boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. PROFILES (1:1 with auth.users; never trusts client-claimed advocate/judge privileges)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  first_name text not null default '',
  last_name text not null default '',
  role text not null default 'student'
    check (role in ('student', 'legal_trainee', 'advocate', 'judge', 'admin')),
  requested_role text not null default 'student'
    check (requested_role in ('student', 'legal_trainee', 'advocate', 'judge')),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  university_id uuid references public.universities(id) on delete set null,
  college_name text,
  registration_no text,
  bar_council_id text,
  judicial_id text,
  verification_notes text,
  verified_at timestamptz,
  verified_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. ROLE VERIFICATION REQUESTS (Separate workflow for Advocate & Judge credentials)
create table if not exists public.role_verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_role text not null check (requested_role in ('advocate', 'judge')),
  credential_id text not null,
  issuing_authority text not null,
  supporting_notes text,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  review_notes text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. SCENARIOS
create table if not exists public.scenarios (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles(id) on delete set null,
  university_id uuid references public.universities(id) on delete set null,
  law_domain text not null,
  case_title text not null,
  case_number text,
  court_name text,
  accused_name text,
  victim_name text,
  statutory_sections text,
  summary text not null,
  prosecution_arguments text,
  defense_arguments text,
  key_evidence text,
  charges text,
  is_public boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. ASSESSMENTS
create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles(id) on delete set null,
  university_id uuid references public.universities(id) on delete set null,
  law_domain text not null,
  difficulty text not null check (difficulty in ('Beginner', 'Intermediate', 'Advanced')),
  question text not null,
  options jsonb not null,
  correct_answer text not null,
  explanation text not null,
  is_published boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. STUDENT ANSWERS
create table if not exists public.student_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  assessment_id uuid references public.assessments(id) on delete set null,
  law_domain text not null,
  difficulty text not null,
  selected_option text not null,
  is_correct boolean not null,
  reasoning_notes text,
  answered_at timestamptz not null default now()
);

-- 7. LEGAL DOCUMENTS (Bail drafts, briefs, memos)
create table if not exists public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  doc_type text not null default 'bail_application'
    check (doc_type in ('bail_application', 'case_brief', 'legal_memo', 'other')),
  title text not null,
  applicant_name text,
  id_reference text,
  fir_number text,
  police_station text,
  charges text,
  bail_type text,
  rationale text,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. CONVERSATIONS (Logic Solver, Library AI, Courtroom transcripts)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module text not null check (module in ('logic_solver', 'library_ai', 'mapper', 'virtual_court')),
  title text not null,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. COURTROOM SESSIONS
create table if not exists public.courtroom_sessions (
  id uuid primary key default gen_random_uuid(),
  session_code text not null unique,
  host_user_id uuid not null references public.profiles(id) on delete cascade,
  opponent_user_id uuid references public.profiles(id) on delete set null,
  judge_user_id uuid references public.profiles(id) on delete set null,
  scenario_id uuid references public.scenarios(id) on delete set null,
  law_domain text not null,
  host_role text not null default 'Victim',
  opponent_mode text not null default 'AI Sara',
  judge_mode text not null default 'AI Judge',
  status text not null default 'active' check (status in ('setup', 'active', 'completed')),
  transcript jsonb not null default '[]'::jsonb,
  bench_analysis jsonb,
  is_public_spectator boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helpful indexes
create index if not exists idx_profiles_role on public.profiles(role, verification_status);
create index if not exists idx_verification_user on public.role_verification_requests(user_id, status);
create index if not exists idx_scenarios_creator on public.scenarios(created_by);
create index if not exists idx_student_answers_user on public.student_answers(user_id, answered_at desc);
create index if not exists idx_legal_docs_user on public.legal_documents(user_id, updated_at desc);
create index if not exists idx_conversations_user on public.conversations(user_id, updated_at desc);
create index if not exists idx_courtroom_code on public.courtroom_sessions(session_code);

-- Timestamp update trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_verif_updated_at on public.role_verification_requests;
create trigger trg_verif_updated_at before update on public.role_verification_requests
  for each row execute function public.set_updated_at();

drop trigger if exists trg_scenarios_updated_at on public.scenarios;
create trigger trg_scenarios_updated_at before update on public.scenarios
  for each row execute function public.set_updated_at();

drop trigger if exists trg_legal_docs_updated_at on public.legal_documents;
create trigger trg_legal_docs_updated_at before update on public.legal_documents
  for each row execute function public.set_updated_at();

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_courtroom_updated_at on public.courtroom_sessions;
create trigger trg_courtroom_updated_at before update on public.courtroom_sessions
  for each row execute function public.set_updated_at();

-- Auto-create safe profile on Supabase Auth signup (never elevates to advocate/judge automatically)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  req_role text;
  safe_role text;
  verif_status text;
begin
  req_role := coalesce(new.raw_user_meta_data ->> 'requested_role', 'student');
  if req_role not in ('student', 'legal_trainee', 'advocate', 'judge') then
    req_role := 'student';
  end if;

  if req_role in ('advocate', 'judge') then
    safe_role := 'student';
    verif_status := 'pending';
  elsif req_role = 'legal_trainee' then
    safe_role := 'legal_trainee';
    verif_status := 'unverified';
  else
    safe_role := 'student';
    verif_status := 'unverified';
  end if;

  insert into public.profiles (
    id, email, first_name, last_name, role, requested_role, verification_status,
    college_name, registration_no, bar_council_id, judicial_id
  )
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', ''),
    safe_role,
    req_role,
    verif_status,
    new.raw_user_meta_data ->> 'college_name',
    new.raw_user_meta_data ->> 'registration_no',
    new.raw_user_meta_data ->> 'bar_council_id',
    new.raw_user_meta_data ->> 'judicial_id'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
