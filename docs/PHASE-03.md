# المرحلة الثالثة — المصادقة
انسخ الملفات إلى جذر المشروع الحالي مع الموافقة على استبدال الملفات المتطابقة فقط. لا تحذف ملفات المرحلة الثانية. أوقف خادمي التطوير.

من الجذر:
```
npm install -w @athari/public -w @athari/admin @supabase/supabase-js @supabase/ssr zod
npm test
npm run lint
npm run typecheck
npm run build
```
الأمر يضيف الحزم المطلوبة إلى التطبيقين ويحدث lockfile الحالي. لا تستبدل package.json أو lockfile يدويًا.

## البيئة
انسخ .env.example إلى .env.local في كل تطبيق. ضع نفس Project URL وPublishable key من Supabase Connect. لا تستخدم service_role. للموقع العام NEXT_PUBLIC_SITE_URL=http://localhost:3000 وللإدارة ADMIN_SITE_URL=http://localhost:3001. استخدم localhost لا عنوان LAN في هذه الخطوة. جلسات التطبيقين تستخدم أسماء cookies مختلفة (ليست حدًا أمنيًا على نفس المضيف؛ استخدم نطاقين مستقلين في الإنتاج). في الإنتاج HTTPS.

## Supabase
Authentication > URL Configuration: Site URL=http://localhost:3000. أضف Redirect URLs: http://localhost:3000/auth/callback و http://localhost:3000/auth/callback?mode=recovery. فعّل Email confirmation. لا تضف تسجيلًا إداريًا عامًا. فعّل TOTP MFA إن لزم. اترك rate limits مفعلة، واضبط SMTP حقيقي قبل الإنتاج.

قوالب البريد الاختيارية لدعم فتح البريد على جهاز آخر: Confirm signup: رابط `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`، Reset password: رابط `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`. عند عدم تغيير القوالب يستخدم المسار PKCE ويحتاج نفس المتصفح.

## حساب المالك
Authentication > Users > Add user > Create new user. أدخل بريد المالك وكلمة مرور قوية وتأكد أن البريد مؤكد فعليًا قبل تفعيل الحساب. افتح phase3_bootstrap_owner.sql وبدل REPLACE_OWNER_EMAIL بالبريد الصحيح ثم نفذه مرة واحدة في SQL Editor. لا تستخدم حسابًا لا تملكه. لا تنشر SQL يحتوي البريد. حساب الناشر يمكن إنشاؤه بنفس الطريقة باستخدام phase3_add_publisher.sql. هذه إدارة يدوية مؤقتة؛ الدعوات وإدارة الحسابات من اللوحة في المرحلة الخامسة.

## OAuth
في Google Cloud Console أنشئ OAuth Web client، وأضف عنوان callback الذي تعرضه Supabase Authentication > Sign In / Providers > Google (عادة https://PROJECT.supabase.co/auth/v1/callback). ضع Client ID وSecret في Supabase فقط وفعل Google. في Meta for Developers أنشئ تطبيقًا يدعم Facebook Login، وأضف نفس callback إلى Valid OAuth Redirect URIs، وضع App ID وApp Secret في Supabase Facebook provider، واضبط وضع التطبيق وصلاحياته ومراجعاته اللازمة. لا تضع الأسرار في env الواجهة. الأزرار تعمل بعد تفعيل المزود وإكمال إعداداته. إعدادات الواجهات قد تختلف. لا يوجد OAuth إداري.

## الاختبارات اليدوية
شغل npm run dev:public و npm run dev:admin في نافذتين. افتح localhost:3000/register وسجل حسابًا عاديًا، أكد البريد واختبر تسجيل الدخول والخروج واستعادة كلمة المرور. افتح localhost:3001/dashboard دون جلسة: يحول للدخول. جرب المستخدم العادي: يرفض. جرب المالك: يتطلب MFA، اضبط المفتاح في تطبيق المصادقة واكتب الرمز. تأكد من الدور الحقيقي. سجل الخروج وجرب فتح secure-panel مباشرة. كرر بحساب الناشر. اختبر Google وFacebook بعد إعداد المزودين. لا تعتبر المرحلة مكتملة قبل نجاح ذلك.

## الحدود
لا توجد وظائف إدارة محتوى بعد. لا يوجد تفعيل OAuth أو SMTP أو اختبار حقيقي من بيئة البناء الحالية. فحص بنيوي فقط؛ يتطلب تثبيت الحزم والبناء محليًا. إدارة الدعوات وإلغاء جلسات الآخرين وسياسة عمر الجلسة المخصصة واختبارات تجاوز الصلاحيات الشاملة مؤجلة؛ استخدم ضوابط Supabase المتاحة حسب الخطة. لا تضع بيانات إنتاج في الاختبارات. راجع https://supabase.com/docs/guides/auth/server-side/creating-a-client و https://supabase.com/docs/guides/auth/auth-mfa .
