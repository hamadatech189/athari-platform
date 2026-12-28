begin;
create policy active_member_gate on public.library_lists as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.library_list_items as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
commit;
