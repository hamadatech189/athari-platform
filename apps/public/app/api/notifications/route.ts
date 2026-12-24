import { supabase } from '../../../lib/supabase';

const headers = { 'Cache-Control': 'private, no-store' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return Response.json({ signedIn: false, unread: 0, items: [] }, { headers });

  const [listResult, countResult] = await Promise.all([
    client.from('user_notifications')
      .select('id,notification_type,title,body,href,created_at,read_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10),
    client.from('user_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .is('read_at', null),
  ]);

  if (listResult.error) {
    return Response.json({ signedIn: true, unread: 0, items: [] }, { headers });
  }
  return Response.json({
    signedIn: true,
    unread: countResult.error ? 0 : (countResult.count ?? 0),
    items: listResult.data ?? [],
  }, { headers });
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'طلب غير مسموح' }, { status: 403, headers });
  }
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) {
    return Response.json({ error: 'يلزم تسجيل الدخول' }, { status: 401, headers });
  }
  const body = await request.json().catch(() => null) as { id?: unknown; all?: unknown } | null;
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'بيانات غير صالحة' }, { status: 400, headers });
  }
  const now = new Date().toISOString();
  if (body.all === true) {
    const { error } = await client.from('user_notifications').update({ read_at: now }).eq('user_id', user.id).is('read_at', null);
    if (error) return Response.json({ error: 'تعذر التحديث' }, { status: 500, headers });
    return Response.json({ ok: true }, { headers });
  }
  if (typeof body.id === 'string' && uuid.test(body.id)) {
    const { error } = await client.from('user_notifications').update({ read_at: now }).eq('id', body.id).eq('user_id', user.id).is('read_at', null);
    if (error) return Response.json({ error: 'تعذر التحديث' }, { status: 500, headers });
    return Response.json({ ok: true }, { headers });
  }
  return Response.json({ error: 'معرف الإشعار غير صالح' }, { status: 400, headers });
}
