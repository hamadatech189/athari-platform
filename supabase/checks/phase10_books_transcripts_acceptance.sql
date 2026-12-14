-- Read-only acceptance checks for Phase 10 (books and transcripts).
-- Run only after applying 20261214001400_books_transcripts.sql.
do $$
declare
  missing text[] := '{}';
  expected text[] := array[
    'books.source','books.rights_note','books.searchable_text','books.display_order',
    'transcripts.pdf_asset_id','transcripts.audio_asset_id','transcripts.related_series_id',
    'transcripts.related_episode_id','transcripts.timed_segments'
  ];
  item text;
begin
  foreach item in array expected loop
    if not exists(
      select 1 from information_schema.columns
      where table_schema='public'
        and table_name=split_part(item,'.',1)
        and column_name=split_part(item,'.',2)
    ) then missing:=array_append(missing,item); end if;
  end loop;
  if coalesce(array_length(missing,1),0)>0 then
    raise exception 'Missing Phase 10 columns: %',array_to_string(missing,', ');
  end if;
  if (select count(*) from public.categories where slug in (
    'books-tawhid-aqidah','books-fiqh-usul','books-hadith-uloom',
    'books-tazkiyah-suluk','books-firaq-milal-nihal'
  ) and parent_id is null)<>5 then
    raise exception 'The five top-level book categories are not present';
  end if;
  if to_regclass('public.content_relations') is null then raise exception 'content_relations table is missing'; end if;
  if to_regclass('public.reading_progress') is null then raise exception 'reading_progress table is missing'; end if;
  if not exists(select 1 from pg_class where oid='public.reading_progress'::regclass and relrowsecurity) then
    raise exception 'reading_progress RLS is not enabled';
  end if;
  if to_regprocedure('public.admin_save_book_metadata(uuid,text,text,text,integer,uuid[])') is null then
    raise exception 'Book metadata RPC is missing';
  end if;
  if to_regprocedure('public.admin_save_transcript_extras(uuid,uuid,uuid,uuid,uuid,jsonb)') is null then
    raise exception 'Transcript extras RPC is missing';
  end if;
  raise notice 'PHASE_10_BOOKS_TRANSCRIPTS_CHECKS_PASSED';
end $$;
