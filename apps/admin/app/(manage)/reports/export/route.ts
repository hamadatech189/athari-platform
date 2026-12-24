import {requirePermission} from '../../../../lib/access';

type Row=Record<string,unknown>;
function csvCell(value:unknown){
 const raw=value==null?'':String(value);
 // Prevent spreadsheet formula execution when a CSV is opened in Excel or Sheets.
 const safe=/^[\s]*[=+@-]/.test(raw)?"'"+raw:raw;
 return '"'+safe.replace(/"/g,'""')+'"';
}
function makeCsv(headers:string[],rows:Row[],keys:string[]){
 const lines=[headers.map(csvCell).join(',')];
 for(const row of rows)lines.push(keys.map(key=>csvCell(row[key])).join(','));
 return '\uFEFF'+lines.join('\r\n');
}
export async function GET(request:Request){
 const {c}=await requirePermission('users.view');
 const type=new URL(request.url).searchParams.get('type');
 let rows:Row[],keys:string[],headers:string[],filename:string;
 if(type==='students'){
  const {data,error}=await c.rpc('admin_user_accounts');
  if(error)return new Response('تعذر قراءة الحسابات.',{status:500});
  rows=(data??[]) as Row[];
  keys=['id','email','display_name','role_name','created_at','last_sign_in_at'];
  headers=['معرف المستخدم','البريد الإلكتروني','الاسم','نوع الحساب','تاريخ التسجيل','آخر دخول'];
  filename='athari-users.csv';
 }else if(type==='content'){
  const {data,error}=await c.from('content_items')
   .select('id,kind,title,slug,status,created_at,published_at')
   .is('deleted_at',null).order('created_at',{ascending:false}).limit(500);
  if(error)return new Response('تعذر قراءة المواد العلمية.',{status:500});
  rows=(data??[]) as Row[];
  keys=['id','kind','title','slug','status','created_at','published_at'];
  headers=['معرف المادة','نوع المادة','العنوان','الرابط','الحالة','تاريخ الإنشاء','النشر'];
  filename='athari-content.csv';
 }else{
  return new Response('نوع التقرير غير صالح.',{status:400});
 }
 return new Response(makeCsv(headers,rows,keys),{headers:{
  'content-type':'text/csv; charset=utf-8',
  'content-disposition':`attachment; filename="${filename}"`,
  'cache-control':'private, no-store',
  'x-content-type-options':'nosniff'
 }});
}
