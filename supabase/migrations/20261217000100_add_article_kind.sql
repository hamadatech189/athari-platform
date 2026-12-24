-- Additive enum extension for scientific articles.
-- Kept outside a transaction block so subsequent migrations can reference 'article'.
alter type public.content_kind add value if not exists 'article';
