do $$
begin
  if to_regclass('public.content_public_sitemap_idx') is null then
    raise exception 'Missing content_public_sitemap_idx';
  end if;
  if to_regclass('public.series_public_sitemap_idx') is null then
    raise exception 'Missing series_public_sitemap_idx';
  end if;
  if to_regclass('public.content_views_popular_idx') is null then
    raise exception 'Missing content_views_popular_idx';
  end if;
end $$;

select 'PHASE_15_RELEASE_HARDENING_CHECKS_PASSED' as result;
