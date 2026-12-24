'use client';

import { useFormStatus } from 'react-dom';
import { Loader2, LogIn } from 'lucide-react';

export function AuthSubmitButton({
  label = 'تسجيل الدخول',
  pendingLabel = 'جاري التحقق...',
}: {
  label?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="auth-submit-btn" disabled={pending}>
      {pending ? (
        <>
          <Loader2 size={18} className="edu-spin" aria-hidden="true" />
          <span>{pendingLabel}</span>
        </>
      ) : (
        <>
          <LogIn size={18} aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
