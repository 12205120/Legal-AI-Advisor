-- Nyaya AI: 008_permissions_grants.sql
-- Least-privilege schema, table, column, RLS policy, and function security hardening.
-- Safe & idempotent to rerun. Does NOT disable RLS, delete data, or widen unauthenticated access.

-- 1. Schema usage for PostgREST roles (public + extensions where Supabase often installs pgvector)
grant usage on schema public to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'extensions') then
    grant usage on schema extensions to anon, authenticated;
  end if;
end $$;

-- 2. Tighten universities public read policy so only approved universities (is_verified = true) are readable
drop policy if exists "universities_public_read" on public.universities;
create policy "universities_public_read"
  on public.universities for select
  to anon, authenticated
  using (is_verified = true);

-- 3. Harden scenarios & assessments RLS so non-admin users cannot publish public or sample records
drop policy if exists "scenarios_insert_own" on public.scenarios;
create policy "scenarios_insert_own"
  on public.scenarios for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and ((is_public = false and is_sample = false) or public.is_admin())
  );

drop policy if exists "scenarios_update_own" on public.scenarios;
create policy "scenarios_update_own"
  on public.scenarios for update
  to authenticated
  using (created_by = auth.uid() or public.is_admin())
  with check (
    (created_by = auth.uid() and is_public = false and is_sample = false)
    or public.is_admin()
  );

drop policy if exists "assessments_insert_own" on public.assessments;
create policy "assessments_insert_own"
  on public.assessments for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and ((is_published = false and is_sample = false) or public.is_admin())
  );

drop policy if exists "assessments_update_own" on public.assessments;
create policy "assessments_update_own"
  on public.assessments for update
  to authenticated
  using (created_by = auth.uid() or public.is_admin())
  with check (
    (created_by = auth.uid() and is_published = false and is_sample = false)
    or public.is_admin()
  );

-- 4. Public read-only access for anon (filtered strictly by RLS: is_verified = true / verification_status = 'verified')
--    Zero write permissions and zero access to private/user tables for anon.
revoke all on
  public.universities,
  public.profiles,
  public.role_verification_requests,
  public.scenarios,
  public.assessments,
  public.student_answers,
  public.legal_documents,
  public.conversations,
  public.courtroom_sessions,
  public.verified_legal_cases,
  public.knowledge_documents,
  public.knowledge_chunks
from anon;

grant select on
  public.universities,
  public.verified_legal_cases,
  public.knowledge_documents,
  public.knowledge_chunks
to anon;

-- 5. Least-privilege table & column permissions for signed-in authenticated users (all rows gated by RLS)
-- 5a. Official reference tables: authenticated ordinary users get SELECT ONLY (no INSERT/UPDATE/DELETE)
revoke all on
  public.universities,
  public.verified_legal_cases
from authenticated;

grant select on
  public.universities,
  public.verified_legal_cases
to authenticated;

-- 5b. Profiles: SELECT own row + column-restricted UPDATE on safe profile fields only
--     (trg_profiles_role_guard + column grants block changing role, verification_status, verified_at, verified_by, email, id)
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (
  first_name,
  last_name,
  college_name,
  registration_no,
  bar_council_id,
  judicial_id,
  university_id
) on public.profiles to authenticated;

-- 5c. User-owned workspace tables (strictly owner-scoped by RLS policies)
grant select, insert, update, delete on
  public.scenarios,
  public.student_answers,
  public.legal_documents,
  public.conversations,
  public.courtroom_sessions
to authenticated;

-- 5d. Verification requests & assessments (no DELETE granted; updates gated by RLS)
grant select, insert, update on
  public.role_verification_requests,
  public.assessments
to authenticated;

-- 5e. Knowledge Engine: authenticated users can SELECT verified/own docs and INSERT only as pending_review;
--     UPDATE is gated by RLS strictly to public.is_admin(); no DELETE granted.
grant select, insert, update on public.knowledge_documents to authenticated;
grant select, insert on public.knowledge_chunks to authenticated;

-- 6. Hybrid Vector Search RPC (SECURITY INVOKER: enforces caller RLS + WHERE d.verification_status = 'verified')
revoke all on function public.search_knowledge_chunks(
  text, vector, text, text, boolean, integer
) from public;

grant execute on function public.search_knowledge_chunks(
  text, vector, text, text, boolean, integer
) to anon, authenticated;
