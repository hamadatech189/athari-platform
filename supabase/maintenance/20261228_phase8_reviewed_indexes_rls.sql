-- Reviewed performance optimizations; access predicates remain equivalent.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_catalog;
create index if not exists "p8_articles_content_id_kind" on public."articles" ("content_id", "kind");
create index if not exists "p8_assessment_answers_graded_by" on public."assessment_answers" ("graded_by");
create index if not exists "p8_assessment_attempts_approved_by" on public."assessment_attempts" ("approved_by");
create index if not exists "p8_assessment_grade_history_grader_id" on public."assessment_grade_history" ("grader_id");
create index if not exists "p8_assessment_grade_history_question_id" on public."assessment_grade_history" ("question_id");
create index if not exists "p8_course_certificate_settings_assessment_id" on public."course_certificate_settings" ("assessment_id");
create index if not exists "p8_course_certificates_approved_by" on public."course_certificates" ("approved_by");
create index if not exists "p8_course_certificates_revoked_by" on public."course_certificates" ("revoked_by");
create index if not exists "p8_course_enrollment_requests_decided_by" on public."course_enrollment_requests" ("decided_by");
create index if not exists "p8_course_enrollments_approved_by" on public."course_enrollments" ("approved_by");
create index if not exists "p8_course_enrollments_request_id" on public."course_enrollments" ("request_id");
create index if not exists "p8_course_lesson_progress_lesson_id_course_id" on public."course_lesson_progress" ("lesson_id", "course_id");
create index if not exists "p8_course_lessons_section_id_course_id" on public."course_lessons" ("section_id", "course_id");
create index if not exists "p8_course_watch_sessions_lesson_id_course_id" on public."course_watch_sessions" ("lesson_id", "course_id");
create index if not exists "p8_courses_category_id" on public."courses" ("category_id");
create index if not exists "p8_education_email_outbox_user_id" on public."education_email_outbox" ("user_id");
create index if not exists "p8_profiles_suspended_by" on public."profiles" ("suspended_by");
alter policy "staff_read_own" on public."admin_staff_accounts" using ((user_id = (select auth.uid())));
alter policy "comments_delete" on public."content_comments" using (((user_id = (select auth.uid())) OR athari_private.admin_has_permission('community.manage'::text)));
alter policy "comments_read" on public."content_comments" using (((status = 'approved'::text) OR (user_id = (select auth.uid())) OR athari_private.admin_has_permission('community.manage'::text)));
alter policy "insert_content" on public."content_items" with check ((( SELECT athari_private.is_admin() AS is_admin) AND ( SELECT athari_private.admin_has_permission('content.create'::text) AS admin_has_permission) AND ( SELECT athari_private.can_manage_content(content_items.kind) AS can_manage_content) AND (created_by = (select auth.uid())) AND (deleted_at IS NULL) AND (status = 'Draft'::content_status)));
alter policy "reports_read" on public."content_reports" using (((reporter_id = (select auth.uid())) OR athari_private.admin_has_permission('community.manage'::text)));
alter policy "fatwa_own_read" on public."fatwa_submissions" using (((user_id = (select auth.uid())) OR athari_private.admin_has_permission('fatwa_inbox.manage'::text)));
alter policy "add_fav" on public."favorites" with check (((user_id = (select auth.uid())) AND athari_private.visible_content(content_id)));
alter policy "read_fav" on public."favorites" using ((user_id = (select auth.uid())));
alter policy "remove_fav" on public."favorites" using ((user_id = (select auth.uid())));
alter policy "lesson_notes_own" on public."lesson_notes" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "own_library_list_items" on public."library_list_items" using ((EXISTS ( SELECT 1
   FROM library_lists l
  WHERE ((l.id = library_list_items.list_id) AND (l.user_id = (select auth.uid()))))));
alter policy "own_library_list_items_delete" on public."library_list_items" using ((EXISTS ( SELECT 1
   FROM library_lists l
  WHERE ((l.id = library_list_items.list_id) AND (l.user_id = (select auth.uid()))))));
alter policy "own_library_list_items_insert" on public."library_list_items" with check (((EXISTS ( SELECT 1
   FROM library_lists l
  WHERE ((l.id = library_list_items.list_id) AND (l.user_id = (select auth.uid()))))) AND (EXISTS ( SELECT 1
   FROM content_items c
  WHERE ((c.id = library_list_items.content_id) AND (c.status = 'Published'::content_status) AND (c.deleted_at IS NULL) AND ((c.published_at IS NULL) OR (c.published_at <= now())))))));
alter policy "own_library_list_items_update" on public."library_list_items" using ((EXISTS ( SELECT 1
   FROM library_lists l
  WHERE ((l.id = library_list_items.list_id) AND (l.user_id = (select auth.uid())))))) with check ((EXISTS ( SELECT 1
   FROM library_lists l
  WHERE ((l.id = library_list_items.list_id) AND (l.user_id = (select auth.uid()))))));
alter policy "own_library_lists" on public."library_lists" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "read_media" on public."media_assets" using ((( SELECT athari_private.is_owner() AS is_owner) OR (( SELECT athari_private.is_admin() AS is_admin) AND ((created_by = (select auth.uid())) OR (status = 'Ready'::media_status)))));
alter policy "own_media_progress" on public."media_progress" using (((user_id = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM content_items c
  WHERE ((c.id = media_progress.content_id) AND (c.kind = ANY (ARRAY['audio'::content_kind, 'video'::content_kind, 'clip'::content_kind])) AND (c.status = 'Published'::content_status) AND (c.deleted_at IS NULL) AND ((c.published_at IS NULL) OR (c.published_at <= now()))))))) with check (((user_id = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM content_items c
  WHERE ((c.id = media_progress.content_id) AND (c.kind = ANY (ARRAY['audio'::content_kind, 'video'::content_kind, 'clip'::content_kind])) AND (c.status = 'Published'::content_status) AND (c.deleted_at IS NULL) AND ((c.published_at IS NULL) OR (c.published_at <= now())))))));
alter policy "own_notification_preferences" on public."notification_preferences" using ((user_id = (select auth.uid())));
alter policy "update_own_notification_preferences" on public."notification_preferences" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "read_jobs" on public."processing_jobs" using ((( SELECT athari_private.is_owner() AS is_owner) OR (( SELECT athari_private.is_admin() AS is_admin) AND (EXISTS ( SELECT 1
   FROM media_assets m
  WHERE ((m.id = processing_jobs.asset_id) AND (m.created_by = (select auth.uid()))))))));
alter policy "edit_profile" on public."profiles" using ((id = (select auth.uid()))) with check ((id = (select auth.uid())));
alter policy "read_profile" on public."profiles" using (((id = (select auth.uid())) OR ( SELECT athari_private.is_owner() AS is_owner)));
alter policy "push_own_all" on public."push_subscriptions" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "own_book_reading_progress" on public."reading_progress" using (((user_id = (select auth.uid())) AND athari_private.read_content(content_id) AND (EXISTS ( SELECT 1
   FROM content_items c
  WHERE ((c.id = reading_progress.content_id) AND (c.kind = 'book'::content_kind)))))) with check (((user_id = (select auth.uid())) AND athari_private.read_content(content_id) AND (EXISTS ( SELECT 1
   FROM content_items c
  WHERE ((c.id = reading_progress.content_id) AND (c.kind = 'book'::content_kind))))));
alter policy "insert_content" on public."scientific_series" with check ((( SELECT athari_private.is_admin() AS is_admin) AND ( SELECT athari_private.admin_has_permission('series.manage'::text) AS admin_has_permission) AND (created_by = (select auth.uid())) AND (deleted_at IS NULL) AND (status = 'Draft'::content_status)));
alter policy "mark_own_notifications_read" on public."user_notifications" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "read_own_notifications" on public."user_notifications" using ((user_id = (select auth.uid())));
alter policy "read_roles" on public."user_roles" using (((user_id = (select auth.uid())) OR ( SELECT athari_private.is_owner() AS is_owner)));
commit;

