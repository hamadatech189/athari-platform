'use client';

import { useState } from 'react';
import { BookOpenText, Minus, Plus, Sun } from 'lucide-react';

export function ReadingModeText({
  text,
  title,
}: {
  text: string;
  title?: string;
}) {
  const [fontSize, setFontSize] = useState(19);
  const [sepia, setSepia] = useState(false);

  return (
    <section aria-label={title ? `وضع القراءة: ${title}` : 'وضع القراءة'}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
        <span className="edu-badge">
          <BookOpenText size={14} aria-hidden="true" />
          <span>وضع القراءة المريح</span>
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="edu-icon-btn" onClick={() => setFontSize(s => Math.max(15, s - 2))} aria-label="تصغير الخط">
            <Minus size={15} />
          </button>
          <span style={{ fontSize: 13, fontWeight: 700, minWidth: 44, textAlign: 'center' }}>{fontSize}px</span>
          <button type="button" className="edu-icon-btn" onClick={() => setFontSize(s => Math.min(28, s + 2))} aria-label="تكبير الخط">
            <Plus size={15} />
          </button>
          <button
            type="button"
            className="edu-btn edu-btn--outline"
            onClick={() => setSepia(v => !v)}
            aria-pressed={sepia}
          >
            <Sun size={15} aria-hidden="true" />
            <span>{sepia ? 'خلفية قياسية' : 'خلفية ورقية'}</span>
          </button>
        </div>
      </div>
      <div className={`edu-reading-mode${sepia ? ' is-sepia' : ''}`} style={{ fontSize, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {text}
      </div>
    </section>
  );
}
