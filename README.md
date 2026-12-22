# منصة تراث الشيخ إمام بن علي الأثري

تطبيق Monorepo يتكون من موقع عام ولوحة إدارة مستقلة، مع Supabase للمصادقة وقاعدة البيانات والتخزين، وخيارات تخزين ملفات Supabase Storage أو Cloudflare R2.

**تطوير حماده عبدالفتاح**

## التطبيقات

- `apps/public`: الموقع العام على المنفذ 3000.
- `apps/admin`: لوحة الإدارة على المنفذ 3001.
- `packages/shared`: الهوية والمكونات والأنماط المشتركة.
- `supabase/migrations`: تغييرات قاعدة البيانات بالترتيب الزمني.
- `supabase/checks`: اختبارات قبول SQL لكل مرحلة.
- `tests`: اختبارات Node.js وHTTP.
- `docs/PRODUCTION-READINESS.md`: دليل الإعداد والنسخ الاحتياطي والإطلاق.

## المتطلبات

- Node.js 22 أو أحدث.
- npm 10 أو أحدث.
- متغيرات Supabase الصحيحة لكل تطبيق في ملف `.env.local` الخاص به.

## التشغيل المحلي

من جذر المشروع:

```powershell
npm ci
npm test
npm run lint
npm run typecheck
npm run build
```

شغّل الموقع العام ولوحة الإدارة في نافذتين منفصلتين:

```powershell
npm run dev:public
npm run dev:admin
```

- الموقع العام: `http://localhost:3000`
- لوحة الإدارة: `http://localhost:3001`

## فحص الإعدادات

```powershell
npm run preflight
```

يفحص وجود أسماء متغيرات البيئة الأساسية، تطابق مشروع Supabase بين التطبيقين، عدم وضع مفاتيح خادمة في تطبيق الواجهة العامة، وقواعد تجاهل ملفات البيئة في Git. لا يطبع قيم الأسرار.

## النسخ الاحتياطي

راجع `docs/PRODUCTION-READINESS.md` قبل أي Migration أو نشر. على Windows:

```powershell
npm run backup:db
npm run verify:db-backup -- -Path "backups\اسم-النسخة.dump"
```

يتطلب ذلك PostgreSQL Command Line Tools ومتغير جلسة مؤقتًا اسمه `SUPABASE_DB_URL`. نسخة قاعدة البيانات لا تشمل ملفات Supabase Storage أو R2؛ يجب نسخها بشكل مستقل.

## اختبارات HTTP

بعد تشغيل التطبيقين محليًا:

```powershell
$env:ATHARI_HTTP_TEST = "1"
npm test
Remove-Item Env:ATHARI_HTTP_TEST
```

الاختبارات التي تظهر `SKIP` لا تعني أنها اجتازت؛ معناها أن اختبار HTTP لم يتم تشغيله.

## GitHub Actions

ملف `.github/workflows/quality.yml` يشغل `npm ci` والاختبارات وESLint وTypeScript على Push وPull Request. بناء Next.js في CI اختياري؛ لتفعيله أنشئ Repository Variable باسم `ATHARI_CI_BUILD=true` وSecrets باسم `ATHARI_CI_SUPABASE_URL` و`ATHARI_CI_SUPABASE_PUBLISHABLE_KEY` لمشروع اختبار منفصل، وليس بيانات الإنتاج.

## النشر

يتم نشر التطبيقين في مشروعي Vercel منفصلين، Root Directory للموقع العام `apps/public` وللإدارة `apps/admin`. يجب تفعيل تضمين ملفات Monorepo خارج Root Directory. راجع دليل الإنتاج قبل إضافة النطاقات أو تفعيل الفهرسة أو إيقاف الصيانة.

لا يحتوي هذا المستودع على ملفات `.env.local` أو أسرار حقيقية. لا تضفها إلى GitHub.
