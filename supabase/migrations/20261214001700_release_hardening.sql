begin;

-- Release-readiness indexes: keep the public sitemap scans ordered and make the
-- homepage's top-content lookup use an index instead of sorting every view row.
create index if not exists content_public_sitemap_idx
  on public.content_items(id)
  include(kind,published_at)
  where status='Published' and deleted_at is null;

create index if not exists series_public_sitemap_idx
  on public.scientific_series(id)
  include(slug)
  where status='Published' and deleted_at is null;

create index if not exists content_views_popular_idx
  on public.content_views(view_count desc,content_id)
  where view_count>0;

comment on index public.content_public_sitemap_idx is
  'Supports ordered sitemap scans of published, non-deleted content.';
comment on index public.series_public_sitemap_idx is
  'Supports ordered sitemap scans of published, non-deleted scientific series.';
comment on index public.content_views_popular_idx is
  'Supports the homepage popular-content lookup.';

notify pgrst,'reload schema';
commit;
