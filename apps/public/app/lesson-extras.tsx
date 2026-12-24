'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Flag, MessageSquare, StickyNote, Trash2 } from 'lucide-react';

export function ReportIssueButton({
  targetType,
  targetId,
  label = 'الإبلاغ عن مشكلة',
}: {
  targetType: 'content' | 'comment' | 'lesson' | 'fatwa' | 'technical';
  targetId?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || reason.trim().length < 3) return;
    setBusy(true);
    setStatus('');
    try {
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_type: targetType, target_id: targetId, reason: reason.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'تعذر إرسال البلاغ');
      setStatus(data.message || 'تم إرسال البلاغ بنجاح.');
      setReason('');
      setTimeout(() => setOpen(false), 1800);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'تعذر إرسال البلاغ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'inline-block' }}>
      <button type="button" className="c6-button" onClick={() => setOpen(o => !o)}>
        <Flag size={15} style={{ display: 'inline', marginInlineEnd: 6 }} aria-hidden="true" />
        <span>{label}</span>
      </button>
      {open && (
        <form onSubmit={submit} className="edu-panel-card" style={{ marginTop: 12, maxWidth: 460, display: 'grid', gap: 10 }}>
          <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 700 }}>
            وصف المشكلة أو الملاحظة
            <textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              rows={3}
              required
              minLength={3}
              maxLength={2000}
              placeholder="مثال: الصوت غير واضح، أو الرابط لا يعمل، أو خطأ في النص..."
              style={{ padding: 10, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface-subtle)', color: 'var(--text)' }}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="edu-btn edu-btn--primary" disabled={busy}>
              {busy ? 'جاري الإرسال...' : 'إرسال البلاغ'}
            </button>
            <button type="button" className="edu-btn edu-btn--outline" onClick={() => setOpen(false)}>إلغاء</button>
          </div>
          {status && <p className="muted" role="status">{status}</p>}
        </form>
      )}
    </div>
  );
}

type NoteItem = {
  id: string;
  note_text: string;
  timestamp_seconds: number | null;
  created_at: string;
};

export function LessonNotesWidget({
  contentId,
  courseLessonId,
}: {
  contentId?: string;
  courseLessonId?: string;
}) {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const qs = contentId
      ? `content_id=${encodeURIComponent(contentId)}`
      : courseLessonId
        ? `lesson_id=${encodeURIComponent(courseLessonId)}`
        : '';
    if (!qs) return;
    try {
      const res = await fetch(`/api/notes?${qs}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { notes?: NoteItem[] };
      return Array.isArray(data.notes) ? data.notes : undefined;
    } catch { /* ignore */ }
  }, [contentId, courseLessonId]);

  useEffect(() => { void load().then((loaded) => { if (loaded) setNotes(loaded); }); }, [load]);

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_id: contentId ?? null,
          course_lesson_id: courseLessonId ?? null,
          note_text: text.trim(),
        }),
      });
      const data = (await res.json()) as { note?: NoteItem; error?: string };
      if (!res.ok || !data.note) throw new Error(data.error || 'تعذر الحفظ');
      setNotes(prev => [data.note!, ...prev]);
      setText('');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'تعذر الحفظ');
    } finally {
      setBusy(false);
    }
  }

  async function removeNote(id: string) {
    setNotes(prev => prev.filter(n => n.id !== id));
    await fetch('/api/notes', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }).catch(() => {});
  }

  return (
    <section className="edu-panel-card" aria-labelledby="lesson-notes-heading">
      <h2 id="lesson-notes-heading" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 18 }}>
        <StickyNote size={18} aria-hidden="true" />
        <span>ملاحظاتي الشخصية</span>
      </h2>
      <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>ملاحظات خاصة بحسابك فقط على هذا الدرس لمراجعتها لاحقًا.</p>
      <form onSubmit={addNote} style={{ display: 'grid', gap: 10 }}>
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          rows={3}
          maxLength={4000}
          placeholder="اكتب فائدة علمية أو تلخيصًا لهذا الدرس..."
          style={{ width: '100%', padding: 11, borderRadius: 11, border: '1px solid var(--line)', background: 'var(--surface-subtle)', color: 'var(--text)' }}
        />
        <div>
          <button type="submit" className="edu-btn edu-btn--secondary" disabled={busy || !text.trim()}>
            {busy ? 'جاري الحفظ...' : 'حفظ الملاحظة'}
          </button>
        </div>
      </form>
      {msg && <p className="auth-error" role="alert" style={{ marginTop: 10 }}>{msg}</p>}
      {notes.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '16px 0 0', display: 'grid', gap: 10 }}>
          {notes.map(note => (
            <li key={note.id} style={{ padding: 12, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface-subtle)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>{note.note_text}</p>
                <small className="muted">{new Date(note.created_at).toLocaleString('ar-EG')}</small>
              </div>
              <button type="button" className="edu-icon-btn" onClick={() => void removeNote(note.id)} aria-label="حذف الملاحظة">
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type CommentItem = {
  id: string;
  body: string;
  status: string;
  created_at: string;
  profiles?: { display_name?: string | null } | null;
};

export function ContentCommentsWidget({
  contentId,
  enabled,
}: {
  contentId: string;
  enabled: boolean;
}) {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/comments?content_id=${encodeURIComponent(contentId)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { comments?: CommentItem[] };
      return Array.isArray(data.comments) ? data.comments : undefined;
    } catch { /* ignore */ }
  }, [contentId]);

  useEffect(() => {
    if (enabled) void load().then((loaded) => { if (loaded) setComments(loaded); });
  }, [enabled, load]);

  if (!enabled) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || text.trim().length < 2) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content_id: contentId, body: text.trim() }),
      });
      const data = (await res.json()) as { comment?: CommentItem; message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'تعذر إرسال التعليق');
      setText('');
      setStatusMsg(data.message || 'تم استلام تعليقك للمراجعة.');
      const loaded = await load(); if (loaded) setComments(loaded);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'تعذر إرسال التعليق');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="edu-panel-card" aria-labelledby="comments-heading">
      <h2 id="comments-heading" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 18 }}>
        <MessageSquare size={18} aria-hidden="true" />
        <span>التعليقات والاستفسارات العلمية</span>
      </h2>
      <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>تُعرض التعليقات بعد مراجعتها واعتمادها من إدارة المنصة.</p>

      <form onSubmit={submit} style={{ display: 'grid', gap: 10 }}>
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          rows={3}
          minLength={2}
          maxLength={2000}
          placeholder="اكتب تعليقًا علميًا أو استفسارًا منضبطًا..."
          style={{ width: '100%', padding: 11, borderRadius: 11, border: '1px solid var(--line)', background: 'var(--surface-subtle)', color: 'var(--text)' }}
        />
        <div>
          <button type="submit" className="edu-btn edu-btn--primary" disabled={busy || text.trim().length < 2}>
            {busy ? 'جاري الإرسال...' : 'إرسال للمراجعة'}
          </button>
        </div>
      </form>
      {statusMsg && <p className="notice" role="status">{statusMsg}</p>}

      {comments.length > 0 ? (
        <ul style={{ listStyle: 'none', padding: 0, margin: '16px 0 0', display: 'grid', gap: 10 }}>
          {comments.map(c => (
            <li key={c.id} style={{ padding: 12, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                <strong>{c.profiles?.display_name || 'طالب علم'}</strong>
                <span className="edu-badge">
                  {c.status === 'approved' ? 'معتمد' : c.status === 'pending' ? 'بانتظار المراجعة' : 'مخفي'}
                </span>
              </div>
              <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>{c.body}</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                <small className="muted">{new Date(c.created_at).toLocaleString('ar-EG')}</small>
                <ReportIssueButton targetType="comment" targetId={c.id} label="إبلاغ عن التعليق" />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted" style={{ marginTop: 12 }}>لا توجد تعليقات معتمدة بعد.</p>
      )}
    </section>
  );
}
