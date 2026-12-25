// Staff accounts are backed by Supabase Auth without email invitations.
// No privileged database or Auth secret is required in the Vercel app;
// staff-management is a verified owner/MFA-only Supabase Edge Function.
export const staffAuthEmail=(username:string)=>username+'@staff.imam-alathri.cc';
