import { supabase } from '../../../lib/supabase';

const headers = { 'Cache-Control': 'private, no-store' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'طلب غير مسموح' }, { status: 403, headers });
  }
  const client = await supabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) {
    return Response.json({ error: 'يلزم تسجيل الدخول' }, { status: 401, headers });
  }

  const body = await request.json().catch(() => null) as {
    action?: unknown;
    attempt_id?: unknown;
    question_id?: unknown;
    selected_option_ids?: unknown;
    answer_text?: unknown;
  } | null;

  if (!body || typeof body !== 'object' || typeof body.attempt_id !== 'string' || !uuid.test(body.attempt_id)) {
    return Response.json({ error: 'معرف المحاولة غير صالح' }, { status: 400, headers });
  }

  if (body.action === 'save') {
    if (typeof body.question_id !== 'string' || !uuid.test(body.question_id)) {
      return Response.json({ error: 'معرف السؤال غير صالح' }, { status: 400, headers });
    }
    const options = Array.isArray(body.selected_option_ids)
      ? body.selected_option_ids.filter((x): x is string => typeof x === 'string' && uuid.test(x))
      : [];
    const answerText = typeof body.answer_text === 'string' ? body.answer_text.slice(0, 10000) : null;

    const { error } = await client.rpc('save_assessment_answer', {
      p_attempt: body.attempt_id,
      p_question: body.question_id,
      p_options: options,
      p_answer: answerText || null,
    });
    if (error) {
      return Response.json({ error: 'تعذر حفظ الإجابة. ربما انتهى وقت الاختبار أو تم تسليمه.' }, { status: 409, headers });
    }
    return Response.json({ ok: true, savedAt: new Date().toISOString() }, { headers });
  }

  if (body.action === 'submit') {
    const { data, error } = await client.rpc('submit_assessment_attempt', { p_attempt: body.attempt_id });
    if (error || !data?.length) {
      return Response.json({ error: 'تعذر تسليم الاختبار. ربما انتهى الوقت أو تم تسليم المحاولة مسبقًا.' }, { status: 409, headers });
    }
    return Response.json({ ok: true, result: data[0] }, { headers });
  }

  return Response.json({ error: 'إجراء غير معروف' }, { status: 400, headers });
}
