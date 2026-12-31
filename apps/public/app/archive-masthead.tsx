import Link from 'next/link';
import {BookOpen,Headphones,Clapperboard,MessageCircleQuestion,Search,ScrollText,Layers,GraduationCap,Library,ArrowUpLeft} from 'lucide-react';

const styles={
 book:{icon:BookOpen,label:'المكتبة والمؤلفات',description:'تصفح الكتب والمؤلفات العلمية، وابحث بالعنوان أو التصنيف.'},
 audio:{icon:Headphones,label:'مجالس العلم',description:'استمع إلى الدروس العلمية وتصفح السلاسل والتفريغات من مكان واحد.'},
 video:{icon:Clapperboard,label:'مجالس العلم المرئية',description:'محاضرات ودروس مرئية مصنفة داخل سلاسل وأقسام واضحة.'},
 series:{icon:Layers,label:'مجالس العلم',description:'انتقل بين السلاسل العلمية والدروس المترابطة بترتيبها.'},
 transcript:{icon:ScrollText,label:'خزانة النصوص',description:'اقرأ التفريغات العلمية وراجع نصوص الدروس.'},
 article:{icon:ScrollText,label:'الفوائد المكتوبة',description:'مجموعة من الفوائد العلمية والدعوية المنشورة.'},
 clip:{icon:Clapperboard,label:'المقاطع والفوائد',description:'مقاطع دعوية وفوائد علمية يسهل الوصول إليها ومشاركتها.'},
 fatwa:{icon:MessageCircleQuestion,label:'الأسئلة والأجوبة',description:'ابحث في الأسئلة والأجوبة الموثقة. النتائج ذات الصلة ليست بالضرورة جوابًا مطابقًا لحالتك.'},
 all:{icon:Search,label:'البحث في التراث',description:'ابحث في المواد المنشورة أو تصفّحها حسب التخصص.'},
 course:{icon:GraduationCap,label:'المسار التعليمي',description:'تعلّم وفق مسارات منظمة، مجانًا. أرسل طلب الالتحاق، وبعد اعتماد الإدارة يمكنك متابعة الدروس داخل حسابك.'},
 library:{icon:Library,label:'المكتبة الشخصية',description:'نظّم محفوظاتك وتابع المواد التي تهتم بها.'},
} as const;
export function ArchiveMasthead({title,kind,description}:{title:string;kind:string|null;description?:string}){
 const entry=styles[kind as keyof typeof styles]??styles.all;
 const Icon=entry.icon;
 return <header className="royal-archive-masthead" data-kind={kind??'all'}>
  <div className="royal-archive-masthead-copy"><span className="royal-masthead-kicker">{entry.label}</span><h1>{title}</h1><p>{description??entry.description}</p>{kind==='fatwa'&&<Link href="/ask-fatwa" className="royal-masthead-action">أرسل سؤالك الشرعي <ArrowUpLeft size={17} aria-hidden="true"/></Link>}</div>
  <div className="royal-archive-masthead-art" aria-hidden="true"><span/><Icon size={68} strokeWidth={1.1}/></div>
 </header>;
}
