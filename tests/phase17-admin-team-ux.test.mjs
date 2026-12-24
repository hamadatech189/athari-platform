import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('admin team page loads owner-only role catalog only for owner',()=>{
 const page=read('apps/admin/app/(manage)/[section]/page.tsx');
 const start=page.indexOf('async function AdministratorsPage');
 const end=page.indexOf('type AdminRoleRow',start);
 const block=page.slice(start,end);
 assert.match(block,/const isOwner=role==='OWNER'/);
 assert.match(block,/roles=isOwner\?/);
});
test('non-owner admins have read-only team view and no assignment or invite controls',()=>{
 const page=read('apps/admin/app/(manage)/[section]/page.tsx');
 const start=page.indexOf('async function AdministratorsPage');
 const end=page.indexOf('type AdminRoleRow',start);
 const block=page.slice(start,end);
 assert.match(block,/!isOwner&&<section/);
 assert.match(block,/{isOwner&&<section className="m-card"><h2>دعوة مسؤول جديد/);
 assert.match(block,/isOwner\?\<form action=\{assignAdminRole\}/);
 assert.match(block,/isOwner&&!i\.accepted_at/);
});
test('server actions independently enforce owner for invite, assignment and revocation',()=>{
 const actions=read('apps/admin/app/(manage)/actions.ts');
 for(const fn of ['assignAdminRole','createAdminInvite','revokeAdminInvite']){
  const i=actions.indexOf('export async function '+fn);
  assert.ok(i>=0,fn+' exists');
  assert.match(actions.slice(i,i+500),/requireOwner\(\)/,fn+' is owner-only');
 }
});
test('admin invitation acceptance requires authenticated user and hashed one-time token',()=>{
 const actions=read('apps/admin/app/(manage)/actions.ts');
 const i=actions.indexOf('export async function acceptAdminInvite');
 const block=actions.slice(i,i+900);
 assert.match(block,/createHash\('sha256'\)/);
 assert.match(block,/admin_accept_invitation/);
 assert.match(block,/redirect\('\/mfa'\)/);
});
