export const kinds={audio:'الدروس الصوتية',video:'الدروس المرئية',book:'الكتب',transcript:'التفريغات',clip:'المقاطع الدعوية',fatwa:'الفتاوى',article:'الفوائد المكتوبة'} as const;
export type Kind=keyof typeof kinds;
export const tables={audio:'audio_lessons',video:'video_lessons',book:'books',transcript:'transcripts',clip:'daawa_clips',fatwa:'fatwas',article:'articles'} as const;
export const routes={audio:'audio',video:'video',books:'book',transcripts:'transcript',clips:'clip',fatwas:'fatwa',benefits:'article'} as const;
export const statuses={Draft:'مسودة',Pending:'قيد المراجعة',Published:'منشور',Archived:'مؤرشف'} as const;
export function isKind(k:string):k is Kind{return Object.hasOwn(kinds,k);}
export function checked<T>(r:{data:T;error:{message:string}|null}):T{if(r.error){console.error('ADMIN_DATABASE',r.error.message);throw new Error('تعذر قراءة البيانات');}return r.data;}
