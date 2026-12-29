'use client';

import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

export function PasswordField({ fresh = false, minimum=12 }: { fresh?: boolean; minimum?:number }) {
  const [show, setShow] = useState(false);
  return (
    <div className="auth-field">
      <label htmlFor="auth-password-input">كلمة المرور</label>
      <div className="auth-input-wrap">
        <Lock size={17} className="auth-input-icon" aria-hidden="true" />
        <input
          id="auth-password-input"
          name="password"
          dir="ltr"
          type={show ? 'text' : 'password'}
          autoComplete={fresh ? 'new-password' : 'current-password'}
          required
          minLength={fresh ? minimum : 1}
          maxLength={128}
          placeholder="••••••••"
        />
        <button
          type="button"
          className="auth-eye-btn"
          onClick={() => setShow(s => !s)}
          aria-label={show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          aria-pressed={show}
        >
          {show ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
