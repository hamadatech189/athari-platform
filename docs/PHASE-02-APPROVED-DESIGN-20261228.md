# تقرير المرحلة 2 — الهوية والتصميم

## التنفيذ
- اعتماد لوحة الألوان الرسمية (#111C32، #1D2B45، #C5A66A، #F5F2EA، #FFFFFF، #242B35، #7B8490) كرموز موحدة، مع ألوان نص ذات تباين كافٍ. فصل اللون الفاتح المخصص عن الوضع الليلي.
- خط IBM Plex Sans Arabic محليًا من حزمة مثبتة الإصدار مع 400/500/600/700، دون طلب خطوط من موقع خارجي.
- مكتبة مشتركة للأزرار والبطاقات والحقول والبحث والترقيم والتبويبات والمسار والقوائم والإشعارات والتحميل والفراغ والخطأ والنوافذ والتأكيد. رُبطت حالات التحميل والخطأ فعليًا بالتطبيقين؛ التأكيد يحمي عملية تنظيف السجلات.
- شريط عام ثابت ومتجاوب، قائمة رئيسية مختصرة وتذييل منظم، وقائمة هاتف قابلة للتنقل بلوحة المفاتيح. روابط الدروس والدورات التي تحتاج بناء الصفحات الوظيفية مؤجلة لمراحلها، والروابط القديمة باقية. لم تُنشأ صفحة شكلية لدورات غير مبنية.
- شريط علوي ولوحة جانبية إدارية قابلة للطي، القائمة تعرض فقط ما تسمح به صلاحيات الخادم، بحث الأقسام، حالة الصفحة النشطة، مسار التنقل، وإغلاق القائمة بالهروب. لم تتغير قواعد صلاحيات الإدارة.
- إصلاح نموذج ألوان المظهر بحيث يعرض القيم المحفوظة فعليًا ويحافظ على مفاتيح الإعدادات الأخرى عند حفظها.
- حركة قصيرة منضبطة، مع احترام prefers-reduced-motion. حافظنا على الصور الأصلية وواجهات الحسابات القائمة.

## Supabase
طبق ترحيل `phase2_approved_design_defaults` الذي أضاف صف site_visual_theme بالقيم المعتمدة فقط عند غيابه، وتمت قراءة القيم الفعلية بعد التنفيذ. لم تُعدّل حالة الصيانة أو بيانات المحتوى أو الحسابات. لا جداول جديدة في هذه المرحلة.

## التحقق
- npm ci: ناجح. ESLint: 0 أخطاء أو تحذيرات. TypeScript: ناجح في التطبيقين.
- Next.js production build المحلي: ناجح في التطبيقين.
- الاختبارات: 205 ناجحة، 0 فشل، 0 تخطي، مع اختبارات HTTP عبر منظومة بيانات محلية معزولة. شملت اختبارات جديدة لألوان الهوية والتباين والخط والقائمة وتخصيص المظهر.
- Chromium: 21 عرضًا فعليًا لشاشات 390 / 768 / 1366، منها الصفحات العامة الست في كل قياس، ودخول لوحة الإدارة المخصصة للمالك ببيانات اختبار معزولة، مع اختبار طي وفتح اللوحة الجانبية والبحث والوضع الليلي وحفظه وإغلاق القائمة. جميع الصفحات 200، دون تجاوز عرض الشاشة أو أخطاء JavaScript غير معالجة. لا تدّعِ أن تجربة حساب حقيقي على الإنتاج قد تمت.
- مراجعة الصور على القياسات الثلاثة تمت دون تعديل بيانات الإنتاج.
- فرع التجميع يحتفظ بتعطيل Git deployments تلقائيًا في Vercel. النشر النهائي من مسؤولية المالك.
- المرحلة التالية: الموقع العلمي العام، تجميع الأقسام، تحرير التعريف، الكتب والدروس والفوائد والفتاوى والبحث. ثم الحسابات، ثم الدورات المجانية.

## الملفات

### معدلة
- `apps/admin/app/(manage)/admin-navigation.tsx`
- `apps/admin/app/(manage)/error.tsx`
- `apps/admin/app/(manage)/layout.tsx`
- `apps/admin/app/(manage)/manage.css`
- `apps/admin/app/(manage)/operations/actions.ts`
- `apps/admin/app/(manage)/operations/page.tsx`
- `apps/admin/app/auth.css`
- `apps/admin/app/globals.css`
- `apps/public/app/error.tsx`
- `apps/public/app/globals.css`
- `apps/public/app/layout.tsx`
- `apps/public/app/loading.tsx`
- `apps/public/app/site-chrome.tsx`
- `apps/public/app/site-drawer.tsx`
- `apps/public/lib/identity.ts`
- `package-lock.json`
- `packages/shared/package.json`
- `packages/shared/src/base.css`
- `packages/shared/src/tokens.css`
- `tests/phase11-identity.test.mjs`
- `tests/phase25-homepage-design.test.mjs`
- `tests/phase26-admin-navigation.test.mjs`
- `tests/phase30-course-experience.test.mjs`
- `tests/phase32-admin-visual-controls.test.mjs`
- `tests/phase40-visual-theme-login-motion.test.mjs`

### جديدة
- `apps/admin/app/(manage)/admin-shell.tsx`
- `apps/admin/app/(manage)/loading.tsx`
- `apps/public/app/public-main-navigation.tsx`
- `apps/public/lib/navigation.ts`
- `docs/IMPLEMENTATION-20261228.md`
- `docs/PHASE-02-APPROVED-DESIGN-20261228.md`
- `packages/shared/src/theme.d.mts`
- `packages/shared/src/theme.mjs`
- `packages/shared/src/ui-interactive.tsx`
- `packages/shared/src/ui.css`
- `packages/shared/src/ui.tsx`
- `supabase/checks/phase42_design_defaults_acceptance.sql`
- `supabase/maintenance/20261228_phase2_design_defaults.sql`
- `tests/phase42-approved-design-system.test.mjs`
