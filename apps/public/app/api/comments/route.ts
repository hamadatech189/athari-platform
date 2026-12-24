import { supabase } from '../../../lib/supabase';

const headers = { 'Cache-Control': 'private, no-store' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const client = await supabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return Response.json({ comments: [] }, { status: 401, headers });

  const contentId = new URL(request.url).searchParams.get('content_id');
  if (!contentId || !uuid.test(contentId)) {
    return Response.json({ error: 'معرف المادة غير صالح' }, { status: 400, headers });
  }

  const { data, error } = await client
    .from('content_comments')
    .select('id,body,status,created_at,user_id,profiles(display_name)')
    .eq('content_id', contentId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return Response.json({ comments: [] }, { headers });
  return Response.json({ comments: data ?? [] }, { headers });
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'طلب غير مسموح' }, { status: 403, headers });
  }
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return Response.json({ error: 'يلزم تسجيل الدخول' }, { status: 401, headers });

  const body = await request.json().catch(() => null) as { content_id?: unknown; body?: unknown } | null;
  const contentId = typeof body?.content_id === 'string' && uuid.test(body.content_id) ? body.content_id : null;
  const text = typeof body?.body === 'string' ? body.body.trim() : '';
  if (!contentId || text.length < 2 || text.length > 2000) {
    return Response.json({ error: 'اكتب تعليقًا مناسبًا (من 2 إلى 2000 حرف).' }, { status: 400, headers });
  }

  const { data, error } = await client
    .from('content_comments')
    .insert({ content_id: contentId, user_id: user.id, body: text })
    .select('id,body,status,created_at')
    .single();
  if (error) {
    return Response.json({ error: 'التعليقات غير مفعلة لهذه المادة أو تعذر الإرسال.' }, { status: 403, headers });
  }
  return Response.json({
    comment: data,
    message: 'تم إرسال تعليقك وسيظهر للجميع بعد مراجعة الإدارة.',
  }, { headers });
}
