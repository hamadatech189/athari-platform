export const SITE_NAME = 'تراث الشيخ إمام بن علي الأثري';
export const DEVELOPER = 'تطوير حماده عبدالفتاح';
export const SECTIONS = [
  { key: 'audio', title: 'الدروس الصوتية', description: 'أرشيف الدروس والمحاضرات المسجلة.', symbol: 'audio' },
  { key: 'video', title: 'الدروس المرئية', description: 'الدروس العلمية المسجلة بالفيديو.', symbol: 'video' },
  { key: 'books', title: 'الكتب', description: 'الكتب العلمية المصنفة في أبواب المكتبة.', symbol: 'book' },
  { key: 'transcripts', title: 'التفريغات النصية', description: 'النصوص المكتوبة للدروس والمحاضرات.', symbol: 'transcript' },
  { key: 'articles', title: 'المقالات العلمية', description: 'المقالات والبحوث العلمية المحررة.', symbol: 'article' },
  { key: 'series', title: 'السلاسل العلمية', description: 'الدروس المرتبة في سلاسل مترابطة.', symbol: 'series' },
  { key: 'clips', title: 'المقاطع الدعوية', description: 'المقاطع المختصرة والمواد الدعوية.', symbol: 'clip' },
  { key: 'fatwas', title: 'الفتاوى الشرعية', description: 'الأسئلة والأجوبة الموثقة بمصادرها.', symbol: 'fatwa' },
] as const;
export type SectionKey = typeof SECTIONS[number]['key'];
export type AdminRole = 'OWNER' | 'PUBLISHER';
export type ContentStatus = 'Draft' | 'Pending' | 'Published' | 'Archived';
