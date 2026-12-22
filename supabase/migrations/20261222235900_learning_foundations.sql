-- Prepared migration only. Do not apply to production before backup and staging review.
create table if not exists public.learning_courses (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 3 and 200),
 slug text not null unique check (char_length(slug) between 2 and 150),
 description text not null default '',
 status text not null default 'Draft' check (status in ('Draft','Published','Archived')),
 published_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.learning_lessons (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.learning_courses(id) on delete cascade,
 content_id uuid not null references public.content_items(id) on delete restrict,
 position integer not null check (position between 1 and 10000),
 title text not null check (char_length(title) between 1 and 200),
 unique(course_id,position),unique(course_id,content_id)
);
create table if not exists public.learning_enrollments (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 course_id uuid not null references public.learning_courses(id) on delete cascade,
 enrolled_at timestamptz not null default now(),
 unique(user_id,course_id)
);
create index if not exists learning_lessons_course_idx on public.learning_lessons(course_id,position);
create index if not exists learning_enrollments_owner_idx on public.learning_enrollments(user_id,enrolled_at desc);
alter table public.learning_courses enable row level security;
alter table public.learning_lessons enable row level security;
alter table public.learning_enrollments enable row level security;
create policy "learning_courses_published" on public.learning_courses for select to anon,authenticated using (status='Published' and (published_at is null or published_at<=now()));
create policy "learning_lessons_published" on public.learning_lessons for select to anon,authenticated using (exists(select 1 from public.learning_courses c where c.id=course_id and c.status='Published' and (c.published_at is null or c.published_at<=now())));
create policy "learning_enrollments_select_own" on public.learning_enrollments for select to authenticated using ((select auth.uid())=user_id);
create policy "learning_enrollments_insert_own" on public.learning_enrollments for insert to authenticated with check ((select auth.uid())=user_id and exists(select 1 from public.learning_courses c where c.id=course_id and c.status='Published' and (c.published_at is null or c.published_at<=now())));
create policy "learning_enrollments_delete_own" on public.learning_enrollments for delete to authenticated using ((select auth.uid())=user_id);
grant select on public.learning_courses,public.learning_lessons to anon,authenticated;
grant select,insert,delete on public.learning_enrollments to authenticated;
-- Course publishing and lesson assignment are reserved for privileged server-side administration.
