// The approved top-level taxonomy. Existing deeper routes remain reachable.
// The /lessons and /courses destinations are introduced in their functional stages.
export const PUBLIC_MAIN_LINKS=[
 {href:'/',label:'تراث الشيخ إمام'},
 {href:'/about',label:'التعريف بالشيخ'},
 {href:'/books',label:'الكتب والمؤلفات'},
 {href:'/lessons',label:'الدروس العلمية'},
 {href:'/clips',label:'المقاطع والفوائد'},
 {href:'/fatwas',label:'الفتاوى الشرعية'},
 {href:'/courses',label:'الدورات العلمية'},
] as const;
