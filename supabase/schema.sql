-- =============================================================================
-- DesignPulse — Supabase PostgreSQL Setup Script
-- =============================================================================
-- Safe to run in the Supabase SQL Editor.
-- Idempotent where practical (uses IF NOT EXISTS / DROP ... IF EXISTS).
-- =============================================================================

-- Enable UUID generation (built into PG13+, ensured here for completeness)
create extension if not exists pgcrypto;

-- =============================================================================
-- 1. TABLES
-- =============================================================================

-- 1.1 profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  role text not null default 'user' check (role in ('user', 'designer')),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.2 products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  created_at timestamptz not null default now()
);

-- 1.3 review_posts
create table if not exists public.review_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  photo_url text,
  issue_text text not null,
  quick_tag text,
  same_feel_count integer not null default 0 check (same_feel_count >= 0),
  created_at timestamptz not null default now()
);

-- 1.4 post_reactions
create table if not exists public.post_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.review_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint post_reactions_post_id_user_id_key unique (post_id, user_id)
);

-- 1.5 issues
create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  label text not null,
  severity text not null,
  frequency integer not null default 0 check (frequency >= 0),
  created_at timestamptz not null default now()
);

-- 1.6 evidence
create table if not exists public.evidence (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues (id) on delete cascade,
  url text not null,
  snippet text not null,
  crag_grade text not null,
  created_at timestamptz not null default now()
);

-- 1.7 recommendations
create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  designer_report text not null,
  user_summary text not null,
  created_at timestamptz not null default now()
);

-- 1.8 feedback
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  recommendation_id uuid not null references public.recommendations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  helpful boolean not null,
  comment text,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- 2. INDEXES
-- =============================================================================

create index if not exists idx_review_posts_user_id on public.review_posts (user_id);
create index if not exists idx_review_posts_product_id on public.review_posts (product_id);
create index if not exists idx_review_posts_created_at on public.review_posts (created_at desc);

create index if not exists idx_post_reactions_post_id on public.post_reactions (post_id);
create index if not exists idx_post_reactions_user_id on public.post_reactions (user_id);

create index if not exists idx_issues_product_id on public.issues (product_id);
create index if not exists idx_evidence_issue_id on public.evidence (issue_id);
create index if not exists idx_recommendations_product_id on public.recommendations (product_id);

create index if not exists idx_feedback_recommendation_id on public.feedback (recommendation_id);
create index if not exists idx_feedback_user_id on public.feedback (user_id);

-- =============================================================================
-- 3. HELPER FUNCTIONS & TRIGGERS
-- =============================================================================

-- 3.1 Role helper for RLS (avoids recursive policies on public.profiles)
create or replace function public.is_designer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'designer'
  );
$$;

-- 3.2 Keep profiles.updated_at current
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
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- 3.3 Auto-create a profile row on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
  resolved_name text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'user');
  if requested_role not in ('user', 'designer') then
    requested_role := 'user';
  end if;

  resolved_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1),
    'User'
  );

  insert into public.profiles (id, name, role, avatar_url)
  values (
    new.id,
    resolved_name,
    requested_role,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 3.4 Automatically keep review_posts.same_feel_count in sync with post_reactions
-- Runs as SECURITY DEFINER so any authenticated user reacting to a post can
-- update its counter even though RLS restricts direct UPDATEs on review_posts.
create or replace function public.sync_same_feel_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.review_posts
      set same_feel_count = same_feel_count + 1
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.review_posts
      set same_feel_count = greatest(same_feel_count - 1, 0)
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_post_reactions_sync_count on public.post_reactions;
create trigger trg_post_reactions_sync_count
  after insert or delete on public.post_reactions
  for each row
  execute function public.sync_same_feel_count();

-- =============================================================================
-- 4. SUPABASE REALTIME
-- =============================================================================

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'review_posts'
  ) then
    alter publication supabase_realtime add table public.review_posts;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'post_reactions'
  ) then
    alter publication supabase_realtime add table public.post_reactions;
  end if;
end $$;

-- =============================================================================
-- 5. STORAGE BUCKET: review-photos (public)
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('review-photos', 'review-photos', true)
on conflict (id) do update
  set public = excluded.public;

-- Storage RLS policies for review-photos
-- Convention: upload files under "<auth.uid()>/<filename>"
drop policy if exists "review_photos_public_read" on storage.objects;
create policy "review_photos_public_read"
  on storage.objects for select
  using (bucket_id = 'review-photos');

drop policy if exists "review_photos_auth_upload" on storage.objects;
create policy "review_photos_auth_upload"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "review_photos_owner_update" on storage.objects;
create policy "review_photos_owner_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "review_photos_owner_delete" on storage.objects;
create policy "review_photos_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- =============================================================================
-- 6. ROW LEVEL SECURITY (RLS)
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.review_posts enable row level security;
alter table public.post_reactions enable row level security;
alter table public.issues enable row level security;
alter table public.evidence enable row level security;
alter table public.recommendations enable row level security;
alter table public.feedback enable row level security;

-- 6.1 profiles
drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read"
  on public.profiles for select
  using (true);

drop policy if exists "profiles_owner_insert" on public.profiles;
create policy "profiles_owner_insert"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_owner_update" on public.profiles;
create policy "profiles_owner_update"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_owner_delete" on public.profiles;
create policy "profiles_owner_delete"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- 6.2 products (public read; authenticated users can insert; designers manage updates/deletes)
drop policy if exists "products_public_read" on public.products;
create policy "products_public_read"
  on public.products for select
  using (true);

drop policy if exists "products_designer_insert" on public.products;
drop policy if exists "Authenticated users can insert products" on public.products;
create policy "Authenticated users can insert products"
  on public.products
  for insert
  to authenticated
  with check (true);

drop policy if exists "products_designer_update" on public.products;
create policy "products_designer_update"
  on public.products for update
  to authenticated
  using (public.is_designer())
  with check (public.is_designer());

drop policy if exists "products_designer_delete" on public.products;
create policy "products_designer_delete"
  on public.products for delete
  to authenticated
  using (public.is_designer());

-- 6.3 review_posts (public read; users can only create/edit/delete their own)
drop policy if exists "review_posts_public_read" on public.review_posts;
create policy "review_posts_public_read"
  on public.review_posts for select
  using (true);

drop policy if exists "review_posts_owner_insert" on public.review_posts;
create policy "review_posts_owner_insert"
  on public.review_posts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "review_posts_owner_update" on public.review_posts;
create policy "review_posts_owner_update"
  on public.review_posts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "review_posts_owner_delete" on public.review_posts;
create policy "review_posts_owner_delete"
  on public.review_posts for delete
  to authenticated
  using (auth.uid() = user_id);

-- 6.4 post_reactions (public read; users can only create/edit/delete their own)
drop policy if exists "post_reactions_public_read" on public.post_reactions;
create policy "post_reactions_public_read"
  on public.post_reactions for select
  using (true);

drop policy if exists "post_reactions_owner_insert" on public.post_reactions;
create policy "post_reactions_owner_insert"
  on public.post_reactions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "post_reactions_owner_update" on public.post_reactions;
create policy "post_reactions_owner_update"
  on public.post_reactions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "post_reactions_owner_delete" on public.post_reactions;
create policy "post_reactions_owner_delete"
  on public.post_reactions for delete
  to authenticated
  using (auth.uid() = user_id);

-- 6.5 issues (public read; designers or service_role manage)
drop policy if exists "issues_public_read" on public.issues;
create policy "issues_public_read"
  on public.issues for select
  using (true);

drop policy if exists "issues_designer_insert" on public.issues;
create policy "issues_designer_insert"
  on public.issues for insert
  to authenticated
  with check (public.is_designer());

drop policy if exists "issues_designer_update" on public.issues;
create policy "issues_designer_update"
  on public.issues for update
  to authenticated
  using (public.is_designer())
  with check (public.is_designer());

drop policy if exists "issues_designer_delete" on public.issues;
create policy "issues_designer_delete"
  on public.issues for delete
  to authenticated
  using (public.is_designer());

-- 6.6 evidence (public read; designers or service_role manage)
drop policy if exists "evidence_public_read" on public.evidence;
create policy "evidence_public_read"
  on public.evidence for select
  using (true);

drop policy if exists "evidence_designer_insert" on public.evidence;
create policy "evidence_designer_insert"
  on public.evidence for insert
  to authenticated
  with check (public.is_designer());

drop policy if exists "evidence_designer_update" on public.evidence;
create policy "evidence_designer_update"
  on public.evidence for update
  to authenticated
  using (public.is_designer())
  with check (public.is_designer());

drop policy if exists "evidence_designer_delete" on public.evidence;
create policy "evidence_designer_delete"
  on public.evidence for delete
  to authenticated
  using (public.is_designer());

-- 6.7 recommendations (public read; designers or service_role manage)
drop policy if exists "recommendations_public_read" on public.recommendations;
create policy "recommendations_public_read"
  on public.recommendations for select
  using (true);

drop policy if exists "recommendations_designer_insert" on public.recommendations;
create policy "recommendations_designer_insert"
  on public.recommendations for insert
  to authenticated
  with check (public.is_designer());

drop policy if exists "recommendations_designer_update" on public.recommendations;
create policy "recommendations_designer_update"
  on public.recommendations for update
  to authenticated
  using (public.is_designer())
  with check (public.is_designer());

drop policy if exists "recommendations_designer_delete" on public.recommendations;
create policy "recommendations_designer_delete"
  on public.recommendations for delete
  to authenticated
  using (public.is_designer());

-- 6.8 feedback (owner or designer can read; users manage only their own)
drop policy if exists "feedback_owner_or_designer_read" on public.feedback;
create policy "feedback_owner_or_designer_read"
  on public.feedback for select
  to authenticated
  using (auth.uid() = user_id or public.is_designer());

drop policy if exists "feedback_owner_insert" on public.feedback;
create policy "feedback_owner_insert"
  on public.feedback for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "feedback_owner_update" on public.feedback;
create policy "feedback_owner_update"
  on public.feedback for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "feedback_owner_delete" on public.feedback;
create policy "feedback_owner_delete"
  on public.feedback for delete
  to authenticated
  using (auth.uid() = user_id);

-- =============================================================================
-- 7. DESIGNER SOLUTIONS & VOTES
-- =============================================================================

-- 7.1 design_solutions
create table if not exists public.design_solutions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  designer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  improvements text not null,
  image_url text,
  endorse_count integer not null default 0 check (endorse_count >= 0),
  created_at timestamptz not null default now()
);

-- 7.2 solution_votes
create table if not exists public.solution_votes (
  id uuid primary key default gen_random_uuid(),
  solution_id uuid not null references public.design_solutions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint solution_votes_solution_id_user_id_key unique (solution_id, user_id)
);

create index if not exists idx_design_solutions_product_id on public.design_solutions (product_id);
create index if not exists idx_design_solutions_designer_id on public.design_solutions (designer_id);
create index if not exists idx_design_solutions_created_at on public.design_solutions (created_at desc);
create index if not exists idx_solution_votes_solution_id on public.solution_votes (solution_id);
create index if not exists idx_solution_votes_user_id on public.solution_votes (user_id);

-- Sync endorse_count on design_solutions when votes are added/removed
create or replace function public.sync_solution_endorse_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.design_solutions
      set endorse_count = endorse_count + 1
      where id = new.solution_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.design_solutions
      set endorse_count = greatest(endorse_count - 1, 0)
      where id = old.solution_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_solution_votes_sync_count on public.solution_votes;
create trigger trg_solution_votes_sync_count
  after insert or delete on public.solution_votes
  for each row
  execute function public.sync_solution_endorse_count();

-- Enable Supabase Realtime on design_solutions and solution_votes
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'design_solutions'
  ) then
    alter publication supabase_realtime add table public.design_solutions;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'solution_votes'
  ) then
    alter publication supabase_realtime add table public.solution_votes;
  end if;
end $$;

-- RLS for design_solutions
alter table public.design_solutions enable row level security;
alter table public.solution_votes enable row level security;

drop policy if exists "design_solutions_public_read" on public.design_solutions;
create policy "design_solutions_public_read"
  on public.design_solutions for select
  using (true);

drop policy if exists "design_solutions_designer_insert" on public.design_solutions;
create policy "design_solutions_designer_insert"
  on public.design_solutions for insert
  to authenticated
  with check (auth.uid() = designer_id and public.is_designer());

drop policy if exists "design_solutions_owner_update" on public.design_solutions;
create policy "design_solutions_owner_update"
  on public.design_solutions for update
  to authenticated
  using (auth.uid() = designer_id)
  with check (auth.uid() = designer_id);

drop policy if exists "design_solutions_owner_delete" on public.design_solutions;
create policy "design_solutions_owner_delete"
  on public.design_solutions for delete
  to authenticated
  using (auth.uid() = designer_id);

-- RLS for solution_votes
drop policy if exists "solution_votes_public_read" on public.solution_votes;
create policy "solution_votes_public_read"
  on public.solution_votes for select
  using (true);

drop policy if exists "solution_votes_owner_insert" on public.solution_votes;
create policy "solution_votes_owner_insert"
  on public.solution_votes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "solution_votes_owner_delete" on public.solution_votes;
create policy "solution_votes_owner_delete"
  on public.solution_votes for delete
  to authenticated
  using (auth.uid() = user_id);

