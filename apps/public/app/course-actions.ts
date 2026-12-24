'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { supabase } from '../lib/supabase';

const uuid = z.string().uuid();

export async function enrollCourse(f: FormData) {
  const course = uuid.safeParse(f.get('course_id'));
  const slug = String(f.get('slug') ?? '');
  if (!course.success) redirect('/courses?error=1');
  const c = await supabase();
  const { data: { user } } = await c.auth.getUser();
  if (!user) redirect('/login');
  const { error } = await c.rpc('enroll_course', { p_course: course.data });
  if (error) redirect(`/courses/${encodeURIComponent(slug)}?error=enroll`);
  redirect(`/courses/${encodeURIComponent(slug)}?enrolled=1`);
}

export async function markLessonComplete(f: FormData) {
  const lesson = uuid.safeParse(f.get('lesson_id'));
  const course = String(f.get('slug') ?? '');
  if (!lesson.success) redirect('/courses');
  const c = await supabase();
  const { data: { user } } = await c.auth.getUser();
  if (!user) redirect('/login');
  const { error } = await c.rpc('update_course_lesson_progress', {
    p_lesson: lesson.data,
    p_position: Number(f.get('position_seconds') || 0),
    p_completed: true,
  });
  if (error) redirect(`/courses/${encodeURIComponent(course)}?lesson=${lesson.data}&error=progress`);
  redirect(`/courses/${encodeURIComponent(course)}?lesson=${lesson.data}&completed=1`);
}

export async function requestCertificate(f: FormData) {
  const course = uuid.safeParse(f.get('course_id'));
  const slug = String(f.get('slug') ?? '');
  if (!course.success) redirect('/courses?error=1');
  const c = await supabase();
  const { data: { user } } = await c.auth.getUser();
  if (!user) redirect('/login');
  const { data, error } = await c.rpc('issue_course_certificate', { p_course: course.data });
  if (error || !data) redirect(`/courses/${encodeURIComponent(slug)}?error=certificate`);
  redirect(`/certificates?issued=${data}`);
}

export async function submitCourseEvaluation(f: FormData) {
  const course = uuid.safeParse(f.get('course_id'));
  const slug = String(f.get('slug') ?? '');
  const rating = Number(f.get('rating'));
  const clarity = Number(f.get('clarity_rating') || rating);
  const benefit = Number(f.get('benefit_rating') || rating);
  const feedback = String(f.get('feedback') ?? '').trim().slice(0, 2000);

  if (!course.success || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    redirect(`/courses/${encodeURIComponent(slug)}?error=evaluation`);
  }
  const c = await supabase();
  const { data: { user } } = await c.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await c.from('course_evaluations').upsert(
    {
      course_id: course.data,
      user_id: user.id,
      rating,
      clarity_rating: Number.isInteger(clarity) && clarity >= 1 && clarity <= 5 ? clarity : rating,
      benefit_rating: Number.isInteger(benefit) && benefit >= 1 && benefit <= 5 ? benefit : rating,
      feedback,
    },
    { onConflict: 'course_id,user_id' },
  );
  if (error) redirect(`/courses/${encodeURIComponent(slug)}?error=evaluation`);
  redirect(`/courses/${encodeURIComponent(slug)}?evaluated=1`);
}
