'use server';

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {requirePermission} from '../../../lib/access';

const statuses = {
 comments: new Set(['pending','approved','rejected','hidden']),
 reports: new Set(['open','in_review','resolved','dismissed'])
};

export async function moderateComment(form:FormData) {
 const {c}=await requirePermission('community.manage');
 const id=String(form.get('id')??'');
 const status=String(form.get('status')??'');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!statuses.comments.has(status))redirect('/community?error=invalid');
 const {error}=await c.from('content_comments').update({status}).eq('id',id);
 if(error)redirect('/community?error=save');
 revalidatePath('/community');
 redirect('/community?saved=comment');
}

export async function reviewReport(form:FormData) {
 const {c}=await requirePermission('community.manage');
 const id=String(form.get('id')??'');
 const status=String(form.get('status')??'');
 const admin_note=String(form.get('admin_note')??'').trim();
 if(!/^[0-9a-f-]{36}$/i.test(id)||!statuses.reports.has(status)||admin_note.length>2000)redirect('/community?error=invalid');
 const {error}=await c.from('content_reports').update({status,admin_note}).eq('id',id);
 if(error)redirect('/community?error=save');
 revalidatePath('/community');
 redirect('/community?saved=report');
}
