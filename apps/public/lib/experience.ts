import { archive, type Entry } from './archive';
import { r2Read } from './r2-sign.mjs';

export type CardMedia = {
  cover?: string;
  duration?: number;
  views?: number;
  category?: string;
  series?: string;
};

type ArtRow = {
  entity_id: string;
  entity_type: string;
  priority: number;
  provider: string;
  bucket: string;
  object_path: string;
  mime_type: string;
  duration_seconds: number | null;
};

async function artFor(content: string[], series: string[], categories: string[]) {
  const c = await archive(), result: Record<string, CardMedia> = {};
  if (!content.length && !series.length && !categories.length) return result;
  const { data, error } = await c.rpc('archive_card_art', {
    p_content: content,
    p_series: series,
    p_categories: categories,
  });
  if (error) {
    console.warn('C6_ART', error.code);
    return result;
  }
  if (!Array.isArray(data)) {
    console.warn('C6_ART_UNEXPECTED_RESULT');
    return result;
  }
  const rows: ArtRow[] = data;
  const buckets = new Map<string, Set<string>>();
  for (const x of rows) {
    if (x.provider === 'supabase' && x.object_path && x.mime_type.startsWith('image/')) {
      const paths = buckets.get(x.bucket) ?? new Set<string>();
      paths.add(x.object_path);
      buckets.set(x.bucket, paths);
    }
  }
  const signed = new Map<string, string>();
  await Promise.all(
    [...buckets].map(async ([bucket, paths]) => {
      const { data: signedUrls, error: signErr } = await c.storage.from(bucket).createSignedUrls([...paths], 3600);
      if (signErr) {
        console.warn('C6_ART_SIGN', signErr.message);
        return;
      }
      for (const x of signedUrls ?? []) {
        if (x.path && x.signedUrl) signed.set(bucket + '/' + x.path, x.signedUrl);
      }
    }),
  );
  for (const x of [...rows].sort((a, b) => a.priority - b.priority)) {
    const entry: CardMedia = result[x.entity_id] ?? {};
    if (x.duration_seconds != null && Number.isFinite(Number(x.duration_seconds))) {
      entry.duration = Number(x.duration_seconds);
    }
    if (!entry.cover) {
      if (x.provider === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(x.object_path)) {
        entry.cover = `https://i.ytimg.com/vi/${x.object_path}/hqdefault.jpg`;
      } else if (x.provider === 'supabase') {
        entry.cover = signed.get(x.bucket + '/' + x.object_path);
      } else if (x.provider === 'r2' && x.mime_type.startsWith('image/')) {
        entry.cover = r2Read(x.bucket, x.object_path) ?? undefined;
      }
    }
    result[x.entity_id] = entry;
  }
  return result;
}

export async function cardMedia(rows: Entry[]): Promise<Record<string, CardMedia>> {
  const contentIds = rows.filter(x => x.kind !== 'series').map(x => x.id);
  const seriesIds = rows.filter(x => x.kind === 'series').map(x => x.id);
  const media = await artFor(contentIds, seriesIds, []);
  if (!contentIds.length) return media;

  try {
    const c = await archive();
    const [viewsRes, itemsRes, epRes] = await Promise.all([
      c.from('content_views').select('content_id,view_count').in('content_id', contentIds),
      c.from('content_items').select('id,categories(name)').in('id', contentIds),
      c.from('episode_content').select('content_id,series_episodes(scientific_series(title))').in('content_id', contentIds),
    ]);
    for (const v of viewsRes.data ?? []) {
      const entry = media[v.content_id] ?? {};
      entry.views = Number(v.view_count ?? 0);
      media[v.content_id] = entry;
    }
    for (const item of itemsRes.data ?? []) {
      const cat = item.categories as unknown as { name?: string } | { name?: string }[] | null;
      const catName = Array.isArray(cat) ? cat[0]?.name : cat?.name;
      if (catName) {
        const entry = media[item.id] ?? {};
        entry.category = catName;
        media[item.id] = entry;
      }
    }
    for (const ep of epRes.data ?? []) {
      const se = ep.series_episodes as unknown as { scientific_series?: { title?: string } | { title?: string }[] | null } | null;
      const ser = se?.scientific_series;
      const serTitle = Array.isArray(ser) ? ser[0]?.title : ser?.title;
      if (serTitle) {
        const entry = media[ep.content_id] ?? {};
        entry.series = serTitle;
        media[ep.content_id] = entry;
      }
    }
  } catch {
    // non-fatal metadata enrichment
  }
  return media;
}

export async function categories() {
  const c = await archive();
  const { data, error } = await c.from('categories').select('id,name').order('name').limit(24);
  if (error) {
    console.warn('C6_CATEGORIES', error.code);
    return [];
  }
  const rows = (data ?? []).map(x => ({ id: String(x.id), name: String(x.name) }));
  const art = await artFor([], [], rows.map(x => x.id));
  return rows.map(x => ({ ...x, cover: art[x.id]?.cover }));
}

export async function liveSetting() {
  const c = await archive();
  const { data, error } = await c.from('site_settings').select('value').eq('key', 'live_stream').eq('is_public', true).maybeSingle();
  if (error) return null;
  const v = data?.value as { id?: unknown; title?: unknown; active?: unknown } | null;
  return v?.active === true && typeof v.id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(v.id)
    ? { id: v.id, title: typeof v.title === 'string' ? v.title : 'البث المباشر' }
    : null;
}
