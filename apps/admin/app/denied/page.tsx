import {AuthFrame} from '../auth-frame';
import {logout} from '../auth-actions';
export default function Page(){return <AuthFrame title="الوصول مرفوض"><p>هذا الحساب لا يملك صلاحية الإدارة أو تم إيقافه.</p><form className="auth-form" action={logout}><button>تسجيل الخروج</button></form></AuthFrame>;}
