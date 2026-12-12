'use client';
import {usePathname} from 'next/navigation';
import {Engagement} from './engagement';
import type {ReactNode} from 'react';
export function MotionPage({children}:{children:ReactNode}){const path=usePathname();return <div className="p81-page" key={path}><Engagement kind="visit" target="site"/>{children}</div>;}
