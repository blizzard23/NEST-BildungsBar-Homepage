-- =========================================================
-- Ausbildungscheck 2027 (/ausbildungscheck)
--
-- Ein Eintrag je Unternehmen und Jahr. Das Unternehmen ist wie im
-- Vertriebscockpit über den (ursprünglichen) Firmennamen aus dem
-- Bewerbungstool verknüpft. Alle Antworten des Gesprächs stehen in
-- "antworten" (jsonb, Aufbau siehe lib/ausbildungscheck.js).
-- Preise und Regeln liegen in vertrieb_einstellungen unter dem
-- Schlüssel "ausbildungscheck" (Tabelle aus supabase/vertrieb.sql).
--
-- Voraussetzung: supabase/vertrieb.sql ist bereits ausgeführt
-- (nutzt dessen Trigger-Funktion public.vertrieb_geaendert).
--
-- Zugriff nur über die Service-Role aus den passwortgeschützten Routen
-- /api/ausbildungscheck/*. anon und authenticated haben keine Rechte.
-- =========================================================

create table if not exists public.ausbildungscheck (
  id                uuid primary key default gen_random_uuid(),
  firma             text not null check (length(btrim(firma)) between 1 and 200),
  jahr              integer not null default 2027 check (jahr between 2020 and 2100),
  status            text not null default 'entwurf' check (status in ('entwurf', 'abgeschlossen')),
  antworten         jsonb not null default '{}'::jsonb check (octet_length(antworten::text) < 200000),
  lexoffice_id      text check (length(lexoffice_id) <= 100),
  lexoffice_am      timestamptz,
  hubspot_id        text check (length(hubspot_id) <= 100),
  hubspot_am        timestamptz,
  abgeschlossen_am  timestamptz,
  erstellt_am       timestamptz not null default now(),
  geaendert_am      timestamptz not null default now(),
  unique (firma, jahr)
);

drop trigger if exists ausbildungscheck_geaendert on public.ausbildungscheck;
create trigger ausbildungscheck_geaendert
  before update on public.ausbildungscheck
  for each row execute function public.vertrieb_geaendert();

alter table public.ausbildungscheck enable row level security;
revoke all on public.ausbildungscheck from anon, authenticated;
