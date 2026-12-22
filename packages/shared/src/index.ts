export const SITE_NAME = 'تراث الشيخ إمام بن علي الأثري';
export const DEVELOPER = 'تطوير حماده عبدالفتاح';
export const NAVIGATION_LINKS = [
  {href:'/',label:'الرئيسية',required:true},
  {href:'/books',label:'الكتب',required:false},
  {href:'/transcripts',label:'التفريغات',required:false},
  {href:'/audio',label:'الصوتيات',required:false},
  {href:'/video',label:'المرئيات',required:false},
  {href:'/series',label:'السلاسل',required:false},
  {href:'/clips',label:'المقاطع',required:false},
  {href:'/fatwas',label:'الفتاوى',required:false},
  {href:'/live',label:'البث المباشر',required:false},
  {href:'/library',label:'مكتبتي',required:false},
  {href:'/about',label:'عن المنصة',required:false},
  {href:'/biography',label:'السيرة الذاتية',required:false},
  {href:'/help',label:'المساعدة',required:false},
  {href:'/contact',label:'التواصل',required:false},
] as const;

export function resolveNavigation(value:unknown) {
  const data=value&&typeof value==='object'?value as {hidden?:unknown;order?:unknown}:{};
  const hidden=Array.isArray(data.hidden)?data.hidden.filter((item):item is string=>typeof item==='string'):[];
  const order=Array.isArray(data.order)?data.order.filter((item):item is string=>typeof item==='string'):[];
  return NAVIGATION_LINKS.map((link,index)=>({link,index}))
    .filter(({link})=>link.required||!hidden.includes(link.href))
    .sort((a,b)=>{
      const ai=order.indexOf(a.link.href),bi=order.indexOf(b.link.href);
      return (ai<0?order.length+a.index:ai)-(bi<0?order.length+b.index:bi);
    }).map(({link})=>link);
}
export const SECTIONS = [
  { key: 'audio', title: 'الدروس الصوتية', description: 'أرشيف الدروس والمحاضرات المسجلة.', symbol: 'audio' },
  { key: 'video', title: 'الدروس المرئية', description: 'الدروس العلمية المسجلة بالفيديو.', symbol: 'video' },
  { key: 'books', title: 'الكتب', description: 'الكتب العلمية المصنفة في أبواب المكتبة.', symbol: 'book' },
  { key: 'transcripts', title: 'التفريغات النصية', description: 'النصوص المكتوبة للدروس والمحاضرات.', symbol: 'transcript' },
  { key: 'series', title: 'السلاسل العلمية', description: 'الدروس المرتبة في سلاسل مترابطة.', symbol: 'series' },
  { key: 'clips', title: 'المقاطع الدعوية', description: 'المقاطع المختصرة والمواد الدعوية.', symbol: 'clip' },
  { key: 'fatwas', title: 'الفتاوى الشرعية', description: 'الأسئلة والأجوبة الموثقة بمصادرها.', symbol: 'fatwa' },
] as const;
export type SectionKey = typeof SECTIONS[number]['key'];
export type AdminRole = 'OWNER' | 'PUBLISHER';
export type ContentStatus = 'Draft' | 'Pending' | 'Published' | 'Archived';
