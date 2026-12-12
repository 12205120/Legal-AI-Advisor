-- Nyaya AI: 006_legal_knowledge_engine.sql
-- Modular Legal Knowledge Engine v1: documents, section/paragraph chunks, pgvector semantic search,
-- hybrid keyword + vector retrieval RPC, and admin review workflow (pending_review -> verified/rejected).

create extension if not exists vector;

create table if not exists public.knowledge_documents (
  id text primary key,
  title text not null,
  issuing_authority text not null,
  document_date text not null,
  jurisdiction text not null,
  legal_domain text not null,
  legislation_status text not null check (
    legislation_status in ('current_legislation', 'historical_legislation', 'judicial_precedent')
  ),
  citation text,
  superseded_by text,
  supersedes text,
  source_url text not null,
  version text not null default 'v1.0',
  source_format text not null default 'curated_json' check (
    source_format in ('curated_json', 'pdf', 'html', 'text')
  ),
  raw_text_checksum text,
  verification_status text not null default 'pending_review' check (
    verification_status in ('pending_review', 'verified', 'rejected')
  ),
  review_notes text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_chunks (
  id text primary key,
  document_id text not null references public.knowledge_documents(id) on delete cascade,
  chunk_index integer not null,
  section_number text,
  paragraph_number text,
  heading text,
  content text not null,
  search_tsv tsvector generated always as (
    to_tsvector(
      'english',
      coalesce(section_number, '') || ' ' ||
      coalesce(paragraph_number, '') || ' ' ||
      coalesce(heading, '') || ' ' ||
      content
    )
  ) stored,
  embedding vector(384)
);

create index if not exists idx_knowledge_docs_verified
  on public.knowledge_documents(verification_status, jurisdiction, legal_domain);

drop trigger if exists trg_knowledge_docs_updated_at on public.knowledge_documents;
create trigger trg_knowledge_docs_updated_at before update on public.knowledge_documents
  for each row execute function public.set_updated_at();

create index if not exists idx_knowledge_chunks_doc
  on public.knowledge_chunks(document_id, chunk_index);

create index if not exists idx_knowledge_chunks_tsv
  on public.knowledge_chunks using gin (search_tsv);

do $$
begin
  create index if not exists idx_knowledge_chunks_embedding
    on public.knowledge_chunks using hnsw (embedding vector_cosine_ops);
exception when others then
  -- Fallback cleanly if pgvector version prefers ivfflat or index deferral
  null;
end $$;

alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks enable row level security;

-- Public/authenticated read strictly for verified documents & their chunks (plus own pending uploads)
drop policy if exists "knowledge_docs_read_verified_or_own" on public.knowledge_documents;
create policy "knowledge_docs_read_verified_or_own"
  on public.knowledge_documents for select
  to anon, authenticated
  using (
    verification_status = 'verified'
    or (auth.uid() is not null and uploaded_by = auth.uid())
    or public.is_admin()
  );

-- Authenticated uploaders MUST insert as pending_review; auto-verification is blocked at DB level
drop policy if exists "knowledge_docs_insert_pending_only" on public.knowledge_documents;
create policy "knowledge_docs_insert_pending_only"
  on public.knowledge_documents for insert
  to authenticated
  with check (
    verification_status = 'pending_review'
    and uploaded_by = auth.uid()
  );

-- Only verified Admins can approve/reject verification status
drop policy if exists "knowledge_docs_admin_update" on public.knowledge_documents;
create policy "knowledge_docs_admin_update"
  on public.knowledge_documents for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "knowledge_chunks_read_verified" on public.knowledge_chunks;
create policy "knowledge_chunks_read_verified"
  on public.knowledge_chunks for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.knowledge_documents d
      where d.id = document_id
        and (
          d.verification_status = 'verified'
          or (auth.uid() is not null and d.uploaded_by = auth.uid())
          or public.is_admin()
        )
    )
  );

drop policy if exists "knowledge_chunks_insert_uploader" on public.knowledge_chunks;
create policy "knowledge_chunks_insert_uploader"
  on public.knowledge_chunks for insert
  to authenticated
  with check (
    exists (
      select 1 from public.knowledge_documents d
      where d.id = document_id
        and d.uploaded_by = auth.uid()
        and d.verification_status = 'pending_review'
    )
    or public.is_admin()
  );

-- Hybrid Keyword (tsvector) + Semantic (pgvector cosine) search RPC restricted to VERIFIED records
create or replace function public.search_knowledge_chunks(
  query_text text,
  query_embedding vector(384),
  filter_jurisdiction text default null,
  filter_domain text default null,
  include_historical boolean default true,
  match_count integer default 6
)
returns table (
  chunk_id text,
  document_id text,
  title text,
  issuing_authority text,
  document_date text,
  jurisdiction text,
  legal_domain text,
  legislation_status text,
  citation text,
  superseded_by text,
  supersedes text,
  source_url text,
  version text,
  section_number text,
  paragraph_number text,
  heading text,
  content text,
  keyword_score double precision,
  semantic_score double precision,
  combined_score double precision
)
language sql
stable
as $$
  with q as (
    select websearch_to_tsquery('english', coalesce(query_text, '')) as tsq
  )
  select
    c.id as chunk_id,
    d.id as document_id,
    d.title,
    d.issuing_authority,
    d.document_date,
    d.jurisdiction,
    d.legal_domain,
    d.legislation_status,
    d.citation,
    d.superseded_by,
    d.supersedes,
    d.source_url,
    d.version,
    c.section_number,
    c.paragraph_number,
    c.heading,
    c.content,
    least(1.0, coalesce(ts_rank_cd(c.search_tsv, q.tsq), 0.0))::double precision as keyword_score,
    case
      when c.embedding is not null then greatest(0.0, 1.0 - (c.embedding <=> query_embedding))::double precision
      else 0.0::double precision
    end as semantic_score,
    (
      0.65 * least(1.0, coalesce(ts_rank_cd(c.search_tsv, q.tsq), 0.0)) +
      0.35 * case when c.embedding is not null then greatest(0.0, 1.0 - (c.embedding <=> query_embedding)) else 0.0 end
    )::double precision as combined_score
  from public.knowledge_chunks c
  join public.knowledge_documents d on d.id = c.document_id
  cross join q
  where d.verification_status = 'verified'
    and (filter_jurisdiction is null or d.jurisdiction = filter_jurisdiction)
    and (filter_domain is null or d.legal_domain ilike '%' || filter_domain || '%')
    and (include_historical = true or d.legislation_status <> 'historical_legislation')
  order by combined_score desc
  limit greatest(1, least(coalesce(match_count, 6), 20));
$$;
