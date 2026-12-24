import { supabase } from '../../../lib/supabase';

const headers = { 'Cache-Control': 'private, no-store' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validTypes = ['content', 'comment', 'lesson', 'fatwa', 'technical'] as const;

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'طلب غير مسموح' }, { status: 403, headers });
  }
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) {
    return Response.json({ error: 'يلزم تسجيل الدخول لإرسال البلاغ' }, { status: 401, headers });
  }
  const body = await request.json().catch(() => null) as { target_type?: unknown; target_id?: unknown; reason?: unknown } | null;
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'بيانات البلاغ غير صالحة' }, { status: 400, headers });
  }
  const targetType = typeof body.target_type === 'string' && (validTypes as readonly string[]).includes(body.target_type)
    ? body.target_type
    : null;
  const targetId = typeof body.target_id === 'string' && uuid.test(body.target_id) ? body.target_id : null;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if (!targetType || reason.length < 3 || reason.length > 2000) {
    return Response.json({ error: 'اكتب وصفًا واضحًا للمشكلة (3 أحرف على الأقل).' }, { status: 400, headers });
  }

  const { error } = await client.from('content_reports').insert({
    reporter_id: user.id,
    target_type: targetType,
    target_id: targetId,
    reason,
  });
  if (error) {
    return Response.json({ error: 'تعذر حفظ البلاغ حاليًا.' }, { status: 500, headers });
  }
  return Response.json({ ok: true, message: 'تم استلام البلاغ وسيراجعه فريق المنصة.' }, { headers });
}
