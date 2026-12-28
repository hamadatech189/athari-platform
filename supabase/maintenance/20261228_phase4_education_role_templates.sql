-- Add only unassigned role templates. Existing users and role mappings remain unchanged.
insert into public.admin_roles(slug,name,description,assignable)
values ('course_supervisor','مشرف الدورات','إدارة شؤون الدورات والالتحاق والمتابعة التعليمية ضمن الصلاحيات المحددة.',true),
('fatwa_supervisor','مشرف الفتاوى','مراجعة أسئلة الفتاوى وإدارة الفتاوى دون صلاحيات إدارة المستخدمين أو المالك.',true)
on conflict(slug) do nothing;
insert into public.admin_permissions(permission_key,label,group_name) values
('courses.manage','إدارة الدورات','التعليم'),
('courses.enrollments','إدارة طلبات الالتحاق','التعليم'),
('courses.students','متابعة طلاب الدورات','التعليم'),
('courses.reports','التقارير التعليمية','التعليم'),
('assessments.manage','إدارة التقييمات والاختبارات','التعليم'),
('certificates.manage','إدارة الشهادات','التعليم')
on conflict do nothing;
insert into public.admin_role_permissions(role_id,permission_key)
select r.id,p.key from public.admin_roles r join (values
 ('course_supervisor','dashboard.view'),('course_supervisor','courses.manage'),('course_supervisor','courses.enrollments'),
 ('course_supervisor','courses.students'),('course_supervisor','courses.reports'),('course_supervisor','assessments.manage'),('course_supervisor','certificates.manage'),
 ('fatwa_supervisor','dashboard.view'),('fatwa_supervisor','content.view'),('fatwa_supervisor','content.create'),('fatwa_supervisor','content.edit_all'),
 ('fatwa_supervisor','content.manage.fatwa'),('fatwa_supervisor','content.publish'),('fatwa_supervisor','content.archive'),('fatwa_supervisor','fatwa_inbox.manage')
) p(role,key) on p.role=r.slug on conflict do nothing;
