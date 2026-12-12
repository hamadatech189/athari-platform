import type { ReactNode } from 'react';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import './auth.css';
export function AuthFrame({title,children}:{title:string;children:ReactNode}) {return <main className="admin-shell"><section className="panel admin-panel"><Brand/><h1>{title}</h1>{children}<div style={{marginTop:20}}><ThemeToggle/></div></section></main>;}
