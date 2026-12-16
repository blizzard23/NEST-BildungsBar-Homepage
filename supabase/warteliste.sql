-- =====================================================================
-- Warteliste für Beratungstermine (Terminbuchung der Gäste)
--
-- Wer keinen passenden Termin findet, trägt sich auf /terminbuchung im
-- Anfrageformular auf die Warteliste ein (ein oder mehrere Standorte).
-- Wird ein gebuchter Platz frei (Gast sagt über den Absage-Link ab oder das
-- Team löscht die Buchung im Partner-Portal), bekommen die Personen auf der
-- Warteliste dieses Standorts automatisch eine E-Mail und, wenn gewünscht,
-- eine WhatsApp mit einem Button, über den sie den Termin direkt buchen.
--
-- Bausteine:
--   1) warteliste               Einträge (Status aktiv/gebucht/abgemeldet/abgelaufen)
--   2) warteliste_hinweise      Wer wurde über welchen freien Termin informiert
--                               (je Eintrag und Termin höchstens einmal); die id
--                               steckt im Buchungs-Link /warteliste/termin/<id>
--   3) warteliste_freie_plaetze Warteschlange freigewordener Plätze, gefüllt
--                               vom Trigger auf buchungen (Absage oder Löschen)
--
-- Die Website liest und schreibt nur mit dem Service-Role-Client
-- (lib/warteliste.js). Besucher haben keinen Zugriff, das Admin-Konto
-- (info@nest-bildungsbar.de) darf im Partner-Portal lesen, ändern, löschen.
--
-- Im Supabase-Projekt als Migration `warteliste` eingespielt.
-- Die Datei ist idempotent und kann erneut ausgeführt werden.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Einträge
-- ---------------------------------------------------------------------
create table if not exists public.warteliste (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  standorte   text[] not null
              check (cardinality(standorte) between 1 and 4
                     and standorte <@ array['Wuppertal', 'Essen', 'Solingen', 'Remscheid']),
  name        text not null check (length(name) between 1 and 120),
  email       text not null check (length(email) between 3 and 160),
  telefon     text check (telefon is null or length(telefon) <= 60),
  whatsapp    boolean not null default false,    -- Opt-in: Hinweis auch per WhatsApp
  schule      text check (schule is null or length(schule) <= 160),
  nachricht   text check (nachricht is null or length(nachricht) <= 4000),
  token       uuid not null unique default gen_random_uuid(), -- Abmelde-Link
  status      text not null default 'aktiv'
              check (status in ('aktiv', 'gebucht', 'abgemeldet', 'abgelaufen')),
  status_am   timestamptz,
  gueltig_bis date not null default ((now() at time zone 'Europe/Berlin')::date + 60),
  hinweise    integer not null default 0,         -- Anzahl verschickter Hinweise
  zuletzt_hinweis_am timestamptz
);

create index if not exists warteliste_aktiv_idx on public.warteliste (status, created_at);
create index if not exists warteliste_email_idx on public.warteliste (lower(email));

-- ---------------------------------------------------------------------
-- 2) Hinweise („Platz frei geworden“)
-- ---------------------------------------------------------------------
create table if not exists public.warteliste_hinweise (
  id            uuid primary key default gen_random_uuid(),
  warteliste_id uuid not null references public.warteliste (id) on delete cascade,
  standort      text not null,
  datum         date not null,
  created_at    timestamptz not null default now(),
  mail          boolean not null default false,  -- Mail verschickt
  whatsapp      boolean not null default false,  -- WhatsApp verschickt
  gebucht_am    timestamptz,                     -- über diesen Hinweis gebucht
  unique (warteliste_id, standort, datum)
);

create index if not exists warteliste_hinweise_termin_idx on public.warteliste_hinweise (standort, datum);

-- ---------------------------------------------------------------------
-- 3) Freigewordene Plätze (Warteschlange)
-- ---------------------------------------------------------------------
create table if not exists public.warteliste_freie_plaetze (
  id             bigint generated always as identity primary key,
  standort       text not null,
  datum          date not null,
  created_at     timestamptz not null default now(),
  verarbeitet_am timestamptz
);

create index if not exists warteliste_freie_plaetze_offen_idx
  on public.warteliste_freie_plaetze (created_at) where verarbeitet_am is null;

-- Trigger: Eine Buchung wird abgesagt (abgesagt_am gesetzt) oder gelöscht.
-- Nur Termine ab morgen (deutsche Zeit) – für heute lohnt kein Hinweis mehr.
create or replace function public.buchung_platz_frei() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  morgen date := (now() at time zone 'Europe/Berlin')::date + 1;
begin
  if tg_op = 'DELETE' then
    if old.abgesagt_am is null and old.datum is not null and old.datum >= morgen then
      insert into public.warteliste_freie_plaetze (standort, datum) values (old.standort, old.datum);
    end if;
    return old;
  end if;
  if new.abgesagt_am is not null and old.abgesagt_am is null
     and new.datum is not null and new.datum >= morgen then
    insert into public.warteliste_freie_plaetze (standort, datum) values (new.standort, new.datum);
  end if;
  return new;
end
$$;

revoke all on function public.buchung_platz_frei() from public, anon, authenticated;

drop trigger if exists buchungen_platz_frei on public.buchungen;
create trigger buchungen_platz_frei
  after delete or update of abgesagt_am on public.buchungen
  for each row execute function public.buchung_platz_frei();

-- ---------------------------------------------------------------------
-- 4) Zugriff: Besucher gar nicht, Admin im Partner-Portal
-- ---------------------------------------------------------------------
alter table public.warteliste enable row level security;
alter table public.warteliste_hinweise enable row level security;
alter table public.warteliste_freie_plaetze enable row level security;

revoke all on public.warteliste, public.warteliste_hinweise, public.warteliste_freie_plaetze from anon;
revoke all on public.warteliste_freie_plaetze from authenticated;

drop policy if exists "warteliste_admin_select" on public.warteliste;
create policy "warteliste_admin_select" on public.warteliste
  for select to authenticated using ( (auth.jwt() ->> 'email') = 'info@nest-bildungsbar.de' );

drop policy if exists "warteliste_admin_update" on public.warteliste;
create policy "warteliste_admin_update" on public.warteliste
  for update to authenticated using ( (auth.jwt() ->> 'email') = 'info@nest-bildungsbar.de' )
  with check ( (auth.jwt() ->> 'email') = 'info@nest-bildungsbar.de' );

drop policy if exists "warteliste_admin_delete" on public.warteliste;
create policy "warteliste_admin_delete" on public.warteliste
  for delete to authenticated using ( (auth.jwt() ->> 'email') = 'info@nest-bildungsbar.de' );

drop policy if exists "warteliste_hinweise_admin_select" on public.warteliste_hinweise;
create policy "warteliste_hinweise_admin_select" on public.warteliste_hinweise
  for select to authenticated using ( (auth.jwt() ->> 'email') = 'info@nest-bildungsbar.de' );
