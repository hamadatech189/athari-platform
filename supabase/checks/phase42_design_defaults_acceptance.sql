-- Read-only check; a pre-existing owner customization is intentionally not overwritten.
select key,is_public,
 value->>'primary' as primary_color,value->>'accent' as accent_color,
 value->>'font' as font_choice,value->>'radius' as radius_choice,
 value->>'background' as background_color
from public.site_settings where key='site_visual_theme';
