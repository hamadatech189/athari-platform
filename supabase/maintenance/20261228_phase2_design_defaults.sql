-- Add the approved default design only if the owner has not saved a theme.
-- The current identity, maintenance state, links and all content remain intact.
insert into public.site_settings(key,value,is_public)
values ('site_visual_theme',
 '{"primary":"#111C32","accent":"#C5A66A","surface":"#FFFFFF","background":"#F5F2EA","text":"#242B35","muted":"#7B8490","font":"system","radius":"rounded","announcement_style":"card"}'::jsonb,
 true)
on conflict (key) do nothing;
