-- Persistent reference numbers are generated for existing and future publications.
alter table public.fatwas add column fatwa_number bigint generated always as identity;
alter table public.fatwas add constraint fatwas_fatwa_number_unique unique(fatwa_number);
