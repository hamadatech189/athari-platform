-- Prepared only: apply to staging after backup, RLS review and verification.
create table if not exists public.student_notes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 content_id uuid not null references public.content_items(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 4000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,content_id)
);
create index if not exists student_notes_owner_idx on public.student_notes(user_id,updated_at desc);
alter table public.student_notes enable row level security;
create policy "student_notes_read_own" on public.student_notes for select to authenticated using ((select auth.uid())=user_id);
create policy "student_notes_insert_own" on public.student_notes for insert to authenticated with check ((select auth.uid())=user_id);
create policy "student_notes_update_own" on public.student_notes for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "student_notes_delete_own" on public.student_notes for delete to authenticated using ((select auth.uid())=user_id);
grant select,insert,update,delete on public.student_notes to authenticated;

create table if not exists public.account_closure_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 reason text check (reason is null or char_length(reason)<=1000),
 status text not null default 'pending' check (status in ('pending','reviewing','completed','rejected')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz
);
create unique index if not exists account_closure_one_open_request on public.account_closure_requests(user_id) where status in ('pending','reviewing');
alter table public.account_closure_requests enable row level security;
create policy "account_closure_read_own" on public.account_closure_requests for select to authenticated using ((select auth.uid())=user_id);
create policy "account_closure_request_own" on public.account_closure_requests for insert to authenticated with check ((select auth.uid())=user_id and status='pending' and reviewed_at is null);
grant select,insert on public.account_closure_requests to authenticated;
-- No direct client UPDATE/DELETE: closure is reviewed by authorized operators.
