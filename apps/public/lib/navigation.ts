// The five heritage sections plus the two explicitly requested educational sections. The brand links to the homepage.
// Legacy detail URLs and private account/education routes remain intact.
export const PUBLIC_MAIN_LINKS=[
 {href:'/about',label:'التعريف بالشيخ',symbol:'✦',description:'سيرة الشيخ والتعريف بمنهجه العلمي.'},
 {href:'/books',label:'الكتب والمؤلفات',symbol:'▤',description:'المؤلفات والكتب العلمية المنشورة.'},
 {href:'/lessons',label:'الدروس العلمية',symbol:'♫',description:'الدروس الصوتية والمرئية والسلاسل والتفريغات.'},
 {href:'/clips',label:'المقاطع والفوائد',symbol:'▷',description:'المقاطع المختصرة والفوائد المكتوبة.'},
 {href:'/fatwas',label:'الفتاوى الشرعية',symbol:'؟',description:'الفتاوى والأجوبة الشرعية المنشورة.'},
 {href:'/courses',label:'الدورات',symbol:'▤',description:'دورات علمية منظمة ومسارات تعلم مجانية.'},
 {href:'/exams',label:'الاختبارات',symbol:'✓',description:'الاختبارات العلمية والنتائج المعتمدة.'},
] as const;

export const HOME_CONTENT_GROUPS=[
 {href:'/books',label:'الكتب والمؤلفات',kinds:[{key:'books',kind:'book'}]},
 {href:'/lessons',label:'الدروس العلمية',kinds:[{key:'audio',kind:'audio'},{key:'video',kind:'video'},{key:'series',kind:'series'},{key:'transcripts',kind:'transcript'}]},
 {href:'/clips',label:'المقاطع والفوائد',kinds:[{key:'clips',kind:'clip'},{key:'articles',kind:'article'}]},
 {href:'/fatwas',label:'الفتاوى الشرعية',kinds:[{key:'fatwas',kind:'fatwa'}]},
] as const;

export function activePublicSection(path:string,href:string){
 const aliases:Record<string,readonly string[]>={'/lessons':['/audio','/video','/series','/transcripts'],'/clips':['/articles'],'/fatwas':['/ask-fatwa'],'/exams':['/account/assessments']};
 return [href,...(aliases[href]??[])].some(prefix=>path===prefix||path.startsWith(prefix+'/'));
}
