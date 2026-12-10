-- Nyaya AI: 002_rls_policies.sql
-- Strict Row Level Security (RLS) and privilege-escalation safeguards

-- Helper: check if caller is a verified admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and verification_status = 'verified'
  );
$$;

-- Helper: check if caller is a verified professional (advocate or judge)
create or replace function public.is_verified_professional()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('advocate', 'judge', 'admin')
      and verification_status = 'verified'
  );
$$;

-- Prevent clients from directly escalating their own role or verification_status
create or replace function public.enforce_profile_role_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow service_role (current_setting('role') = 'service_role' or auth.uid() is null in SQL editor/migrations)
  if auth.uid() is null or current_setting('request.jwt.claim.role', true) = 'service_role' or public.is_admin() then
    return new;
  end if;

  -- Authenticated non-admin users cannot alter role, verification_status, verified_at, or verified_by
  if new.role is distinct from old.role
     or new.verification_status is distinct from old.verification_status
     or new.verified_at is distinct from old.verified_at
     or new.verified_by is distinct from old.verified_by then
    raise exception 'Privilege escalation forbidden: professional roles require separate verification.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_role_guard on public.profiles;
create trigger trg_profiles_role_guard
  before update on public.profiles
  for each row execute function public.enforce_profile_role_integrity();

-- Enable RLS on all tables
alter table public.universities enable row level security;
alter table public.profiles enable row level security;
alter table public.role_verification_requests enable row level security;
alter table public.scenarios enable row level security;
alter table public.assessments enable row level security;
alter table public.student_answers enable row level security;
alter table public.legal_documents enable row level security;
alter table public.conversations enable row level security;
alter table public.courtroom_sessions enable row level security;

-- UNIVERSITIES
drop policy if exists "universities_public_read" on public.universities;
create policy "universities_public_read"
  on public.universities for select
  to anon, authenticated
  using (true);

drop policy if exists "universities_admin_write" on public.universities;
create policy "universities_admin_write"
  on public.universities for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- PROFILES
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- ROLE VERIFICATION REQUESTS
drop policy if exists "verif_select_own_or_admin" on public.role_verification_requests;
create policy "verif_select_own_or_admin"
  on public.role_verification_requests for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "verif_insert_own_pending" on public.role_verification_requests;
create policy "verif_insert_own_pending"
  on public.role_verification_requests for insert
  to authenticated
  with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "verif_admin_update" on public.role_verification_requests;
create policy "verif_admin_update"
  on public.role_verification_requests for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- SCENARIOS
drop policy if exists "scenarios_select_accessible" on public.scenarios;
create policy "scenarios_select_accessible"
  on public.scenarios for select
  to authenticated
  using (is_public = true or created_by = auth.uid() or public.is_admin());

drop policy if exists "scenarios_insert_own" on public.scenarios;
create policy "scenarios_insert_own"
  on public.scenarios for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "scenarios_update_own" on public.scenarios;
create policy "scenarios_update_own"
  on public.scenarios for update
  to authenticated
  using (created_by = auth.uid() or public.is_admin())
  with check (created_by = auth.uid() or public.is_admin());

drop policy if exists "scenarios_delete_own" on public.scenarios;
create policy "scenarios_delete_own"
  on public.scenarios for delete
  to authenticated
  using (created_by = auth.uid() or public.is_admin());

-- ASSESSMENTS
drop policy if exists "assessments_select_published" on public.assessments;
create policy "assessments_select_published"
  on public.assessments for select
  to authenticated
  using (is_published = true or created_by = auth.uid() or public.is_admin());

drop policy if exists "assessments_insert_own" on public.assessments;
create policy "assessments_insert_own"
  on public.assessments for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "assessments_update_own" on public.assessments;
create policy "assessments_update_own"
  on public.assessments for update
  to authenticated
  using (created_by = auth.uid() or public.is_admin())
  with check (created_by = auth.uid() or public.is_admin());

-- STUDENT ANSWERS (Strictly own records)
drop policy if exists "student_answers_own_all" on public.student_answers;
create policy "student_answers_own_all"
  on public.student_answers for all
  to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

-- LEGAL DOCUMENTS (Strictly private to owner)
drop policy if exists "legal_documents_own_all" on public.legal_documents;
create policy "legal_documents_own_all"
  on public.legal_documents for all
  to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

-- CONVERSATIONS (Strictly private to owner)
drop policy if exists "conversations_own_all" on public.conversations;
create policy "conversations_own_all"
  on public.conversations for all
  to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

-- COURTROOM SESSIONS
drop policy if exists "courtroom_select_participants_or_spectator" on public.courtroom_sessions;
create policy "courtroom_select_participants_or_spectator"
  on public.courtroom_sessions for select
  to authenticated
  using (
    host_user_id = auth.uid()
    or opponent_user_id = auth.uid()
    or judge_user_id = auth.uid()
    or is_public_spectator = true
    or public.is_admin()
  );

drop policy if exists "courtroom_insert_host" on public.courtroom_sessions;
create policy "courtroom_insert_host"
  on public.courtroom_sessions for insert
  to authenticated
  with check (host_user_id = auth.uid());

drop policy if exists "courtroom_update_participants" on public.courtroom_sessions;
create policy "courtroom_update_participants"
  on public.courtroom_sessions for update
  to authenticated
  using (
    host_user_id = auth.uid()
    or opponent_user_id = auth.uid()
    or judge_user_id = auth.uid()
    or public.is_admin()
  )
  with check (
    host_user_id = auth.uid()
    or opponent_user_id = auth.uid()
    or judge_user_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "courtroom_delete_host" on public.courtroom_sessions;
create policy "courtroom_delete_host"
  on public.courtroom_sessions for delete
  to authenticated
  using (host_user_id = auth.uid() or public.is_admin());
