-- Nyaya AI: 005_logic_solver.sql
-- Extends conversations & student_answers for Logic Solver progressive hints, structured evaluations & scenario links

alter table public.conversations
  add column if not exists scenario_ref text,
  add column if not exists solver_mode text default 'independent',
  add column if not exists highest_hint_level integer not null default 0,
  add column if not exists last_feedback jsonb;

alter table public.student_answers
  add column if not exists solver_mode text,
  add column if not exists overall_score integer,
  add column if not exists evaluation_feedback jsonb;

create index if not exists idx_conversations_module
  on public.conversations(user_id, module, updated_at desc);
