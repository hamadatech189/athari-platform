'use client';

import { useFormStatus } from 'react-dom';
import { Loader2, ShieldCheck } from 'lucide-react';

export function AdminSubmitButton({ label = 'دخول آمن' }: { label?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="auth-submit-btn" disabled={pending}>
      {pending ? (
        <>
          <Loader2 size={18} className="edu-spin" aria-hidden="true" />
          <span>جاري التحقق...</span>
        </>
      ) : (
        <>
          <ShieldCheck size={18} aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
