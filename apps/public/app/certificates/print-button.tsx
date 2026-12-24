'use client';

import { Printer } from 'lucide-react';

export function PrintCertificateButton() {
  return (
    <button type="button" className="edu-btn edu-btn--primary no-print" onClick={() => window.print()}>
      <Printer size={16} aria-hidden="true" />
      <span>طباعة / حفظ كـ PDF</span>
    </button>
  );
}
