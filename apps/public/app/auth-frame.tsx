import type { ReactNode } from 'react';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import Link from 'next/link';
import {identity} from '../lib/identity';
import './auth.css';
export async function AuthFrame({title,children}:{title:string;children:ReactNode}) {const branding=await identity();return <main className="admin-shell"><section className="panel admin-panel"><Brand/><h1>{title}</h1>{children}<div className="auth-links"><Link href="/terms">شروط الاستخدام</Link><Link href="/privacy">سياسة الخصوصية</Link></div><p>الدعم الفني: <a href={`tel:${branding.support_phone.replace(/[^+0-9]/g,'')}`} dir="ltr">{branding.support_phone}</a></p><div style={{marginTop:20}}><ThemeToggle/></div></section></main>;}
