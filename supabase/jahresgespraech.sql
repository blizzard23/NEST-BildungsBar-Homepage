-- =========================================================
-- Jahresgespräch (/jahresgespraech): gebuchte und angefragte Termine
--
-- Jede Buchung über die Website landet hier, damit der Ausbildungscheck
-- (/ausbildungscheck, Reiter "Termine") zeigt, welches Unternehmen schon
-- einen Termin hat. Der Termin selbst steht zusätzlich im Outlook-Kalender.
--
-- "firma" ist wie bei ausbildungscheck und vertrieb_partner der
-- (ursprüngliche) Firmenname aus dem Bewerbungstool. Wählt der Partner sein
-- Unternehmen im Dropdown oder passt der eingetippte Name eindeutig, wird
-- die Buchung automatisch zugeordnet; sonst bleibt firma leer und das Team
-- ordnet sie im Ausbildungscheck von Hand zu.
--
-- Voraussetzung: supabase/vertrieb.sql ist bereits ausgeführt
-- (nutzt dessen Trigger-Funktion public.vertrieb_geaendert).
--
-- Zugriff nur über die Service-Role (/api/jahresgespraech schreibt,
-- /api/ausbildungscheck liest). anon und authenticated haben keine Rechte.
-- =========================================================

create table if not exists public.jahresgespraech_buchungen (
  id            uuid primary key default gen_random_uuid(),
  firma         text check (length(btrim(firma)) between 1 and 200),
  unternehmen   text not null check (length(btrim(unternehmen)) between 1 and 200),
  name          text not null check (length(name) <= 200),
  email         text not null check (length(email) <= 200),
  telefon       text check (length(telefon) <= 100),
  adresse       text check (length(adresse) <= 300),
  nachricht     text check (length(nachricht) <= 2000),
  datum         date not null,
  uhrzeit       text not null check (uhrzeit ~ '^[0-2][0-9]:[0-5][0-9]$'),
  -- gebucht: im Kalender eingetragen; angefragt: Wunsch per Mail ans Team;
  -- abgesagt: im Ausbildungscheck entfernt
  status        text not null default 'gebucht' check (status in ('gebucht', 'angefragt', 'abgesagt')),
  event_id      text check (length(event_id) <= 500),
  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now()
);

create index if not exists jahresgespraech_buchungen_firma_idx on public.jahresgespraech_buchungen (firma);
create index if not exists jahresgespraech_buchungen_datum_idx on public.jahresgespraech_buchungen (datum);

drop trigger if exists jahresgespraech_buchungen_geaendert on public.jahresgespraech_buchungen;
create trigger jahresgespraech_buchungen_geaendert
  before update on public.jahresgespraech_buchungen
  for each row execute function public.vertrieb_geaendert();

alter table public.jahresgespraech_buchungen enable row level security;
revoke all on public.jahresgespraech_buchungen from anon, authenticated;
