// The RPC's legacy href points at public archive paths, not the admin editor.
// Resolve only known, internal management routes from the reference type and ID.
export function mediaUsageHref(reference) {
  const type=reference?.reference_type;
  if (type==='شعار الموقع'||type==='صورة الواجهة الرئيسية')return '/operations';
  if (type==='غلاف سلسلة')return '/series';
  if (type==='صورة تصنيف')return '/categories';
  if (['غلاف مادة','ملف صوتي','ملف مرئي','ملف كتاب','مقطع دعوي','ملف PDF للتفريغ','تسجيل التفريغ','مرفق فتوى'].includes(type) &&
      typeof reference.reference_id==='string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reference.reference_id)) {
    return '/content/'+reference.reference_id;
  }
  return null;
}
