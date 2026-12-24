import { supabase } from '../../../lib/supabase';

const headers = { 'Cache-Control': 'private, no-store' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return Response.json({ notes: [] }, { status: 401, headers });

  const url = new URL(request.url);
  const contentId = url.searchParams.get('content_id');
  const lessonId = url.searchParams.get('lesson_id');

  let query = client
    .from('lesson_notes')
    .select('id,content_id,course_lesson_id,timestamp_seconds,note_text,created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (contentId && uuid.test(contentId)) query = query.eq('content_id', contentId);
  if (lessonId && uuid.test(lessonId)) query = query.eq('course_lesson_id', lessonId);

  const { data, error } = await query;
  if (error) return Response.json({ notes: [] }, { headers });
  return Response.json({ notes: data ?? [] }, { headers });
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'طلب غير مسموح' }, { status: 403, headers });
  }
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return Response.json({ error: 'يلزم تسجيل الدخول' }, { status: 401, headers });

  const body = await request.json().catch(() => null) as {
    content_id?: unknown;
    course_lesson_id?: unknown;
    timestamp_seconds?: unknown;
    note_text?: unknown;
  } | null;

  const contentId = typeof body?.content_id === 'string' && uuid.test(body.content_id) ? body.content_id : null;
  const lessonId = typeof body?.course_lesson_id === 'string' && uuid.test(body.course_lesson_id) ? body.course_lesson_id : null;
  const noteText = typeof body?.note_text === 'string' ? body.note_text.trim() : '';
  const ts = typeof body?.timestamp_seconds === 'number' && Number.isFinite(body.timestamp_seconds) && body.timestamp_seconds >= 0
    ? Math.floor(body.timestamp_seconds)
    : null;

  if ((!contentId && !lessonId) || noteText.length < 1 || noteText.length > 4000) {
    return Response.json({ error: 'بيانات الملاحظة غير صالحة' }, { status: 400, headers });
  }

  const { data, error } = await client
    .from('lesson_notes')
    .insert({ user_id: user.id, content_id: contentId, course_lesson_id: lessonId, timestamp_seconds: ts, note_text: noteText })
    .select('id,content_id,course_lesson_id,timestamp_seconds,note_text,created_at')
    .single();
  if (error) return Response.json({ error: 'تعذر حفظ الملاحظة' }, { status: 500, headers });
  return Response.json({ note: data }, { headers });
}

export async function DELETE(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'طلب غير مسموح' }, { status: 403, headers });
  }
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return Response.json({ error: 'يلزم تسجيل الدخول' }, { status: 401, headers });

  const body = await request.json().catch(() => null) as { id?: unknown } | null;
  if (typeof body?.id !== 'string' || !uuid.test(body.id)) {
    return Response.json({ error: 'معرف الملاحظة غير صالح' }, { status: 400, headers });
  }

  const { error } = await client.from('lesson_notes').delete().eq('id', body.id).eq('user_id', user.id);
  if (error) return Response.json({ error: 'تعذر حذف الملاحظة' }, { status: 500, headers });
  return Response.json({ ok: true }, { headers });
}
