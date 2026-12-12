# المرحلة 8.1 — تحسين تجربة الفتاوى والتشغيل
التحديث مبني على 8 + 7 + 6C.2. لا يعيد المشروع. أوقف السيرفرات، احتفظ بنسخة، فك التحديث في الجذر. لا تنفذ migration القديمة مجددًا.
1. نفذ `supabase/migrations/20261212001200_launch_experience.sql` على Supabase بعد النسخ الاحتياطي.
2. نفذ `supabase/checks/phase81_acceptance.sql`؛ المتوقع PHASE_81_CHECKS_PASSED. نفذ أيضًا phase8_acceptance.sql إذا لم تنفذه.
3. `node --test tests/phase81.test.cjs tests/phase8-security.test.mjs tests/phase6c-offline.test.mjs tests/phase6c2-r2.test.mjs tests/phase7-seo.test.cjs tests/structure.test.mjs`
4. `npm run typecheck` ثم `npm run lint` ثم `npm run build`.
5. شغل الموقعين. افتح /operations في الإدارة بحساب المالك فقط. غيّر الشعار والوصف، اختبر الصيانة ثم أوقفها، اختبر الفتوى بمصدر حقيقي، البحث والروابط والمشغل المتواصل والمفضلة. سجّل دخول مستخدم وجرّب البحث وفتح مادة وتشغيل صوت، ثم تحقق من الإحصاءات. اختبر منع الناشر من /operations و/api/owner-export. شغل اختبارات HTTP: `$env:ATHARI_HTTP_TEST="1"` ثم `node --test tests/phase8-http.test.mjs tests/phase81-http.test.mjs`.
6. حافظ على SEO_INDEXING=false حاليًا. المرحلة 9 لاحقًا بعد قبول المرحلة واختبار الاستعادة.

حدود: البحث متخصص لفظيًا، ليس فهمًا دلاليًا أو محرك فتوى AI. الإحصاءات للمسجلين فقط، ليست قياسًا لكل الزوار. لا نسجل نص الأسئلة الخاصة. صيانة العرض تعيد 503 للصفحات وليست إغلاقًا أمنيًا للـAPI أو النسخ المحفوظة. تخزين R2 يبقى اختياريًا ولم يختبر فعليًا. صور المشاركة الثابتة وManifest وبعض العلامات الثابتة لم تتغير. التصدير JSON جزئي للمالك، لا يغني عن النسخة الكاملة من قاعدة البيانات والملفات واستعادتها في بيئة اختبار. دليل المالك ومسؤول النشر ونص AI في docs/*.txt.
