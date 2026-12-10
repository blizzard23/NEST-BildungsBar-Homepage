-- =====================================================================
-- NEST BildungsBar – Veranstaltungen: Erinnerung am Vortag & Abmeldung
--
-- Unternehmen, die sich zu einer Veranstaltung angemeldet haben,
--   * bekommen am Vortag eine Erinnerungsmail (Cron /api/cron/erinnerungen),
--   * können sich wieder abmelden: über den Link in der Bestätigungs- und
--     der Erinnerungsmail (ohne Login, nur mit dem Abmelde-Token) oder im
--     Partner-Portal an der Veranstaltungskarte.
--
-- Bausteine:
--   1) veranstaltung_anmeldungen: neue Spalten
--        partner_id     – Portal-Konto, wenn die Anmeldung eingeloggt kam
--        abmelde_token  – geheimer Schlüssel für den Abmelde-Link
--        abgemeldet_am  – gesetzt = abgemeldet (Zeile bleibt für den Admin sichtbar)
--        erinnert_am    – Erinnerung verschickt (nichts doppelt)
--   2) RLS: Partner sehen ihre eigenen Anmeldungen (Portal-Konto oder
--      Login-Adresse), partner_id darf nur das eigene Konto sein
--   3) veranstaltung_anmeldungen_anzahl(): zählt Abgemeldete nicht mehr mit
--   4) veranstaltung_anmeldung_per_token(token): Daten für die Abmeldeseite
--   5) veranstaltung_abmelden(token): Abmeldung ausführen
--
-- Setzt veranstaltung-anmeldungen.sql voraus. Idempotent, kann erneut
-- ausgeführt werden. Im Supabase-Projekt als Migration
-- `veranstaltung_erinnerung_abmeldung` eingespielt.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Neue Spalten
-- ---------------------------------------------------------------------
alter table public.veranstaltung_anmeldungen
  add column if not exists partner_id    uuid references auth.users(id) on delete set null,
  add column if not exists abmelde_token uuid not null default gen_random_uuid(),
  add column if not exists abgemeldet_am timestamptz,
  add column if not exists erinnert_am   timestamptz;

create unique index if not exists veranstaltung_anmeldungen_token_key
  on public.veranstaltung_anmeldungen (abmelde_token);
create index if not exists veranstaltung_anmeldungen_partner_idx
  on public.veranstaltung_anmeldungen (partner_id);

-- ---------------------------------------------------------------------
-- 2) RLS
-- ---------------------------------------------------------------------
-- Anmelden darf weiterhin jede:r. partner_id nur mit dem eigenen Konto,
-- Abmelde- und Erinnerungsstatus setzt nur der Server.
drop policy if exists "va_anmeldung_insert_public" on public.veranstaltung_anmeldungen;
create policy "va_anmeldung_insert_public" on public.veranstaltung_anmeldungen
  for insert with check (
    (partner_id is null or partner_id = (select auth.uid()))
    and abgemeldet_am is null
    and erinnert_am is null
  );

-- Partner sehen ihre eigenen Anmeldungen: eingeloggt angemeldet oder mit der
-- (bestätigten) Adresse ihres Portal-Zugangs.
drop policy if exists "va_anmeldung_partner_select" on public.veranstaltung_anmeldungen;
create policy "va_anmeldung_partner_select" on public.veranstaltung_anmeldungen
  for select to authenticated using (
    partner_id = (select auth.uid())
    or lower(email) = lower((select auth.jwt() ->> 'email'))
  );

-- ---------------------------------------------------------------------
-- 3) Anmeldezahl ohne Abgemeldete
-- ---------------------------------------------------------------------
create or replace function public.veranstaltung_anmeldungen_anzahl()
returns table(veranstaltung_id uuid, anzahl bigint)
language sql security definer set search_path = public as $$
  select veranstaltung_id, count(*)::bigint
  from public.veranstaltung_anmeldungen
  where abgemeldet_am is null
  group by veranstaltung_id;
$$;
grant execute on function public.veranstaltung_anmeldungen_anzahl() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) Abmeldeseite: Anmeldung zum Token anzeigen (ohne Login)
-- ---------------------------------------------------------------------
create or replace function public.veranstaltung_anmeldung_per_token(p_token uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'firma', a.firma,
    'name', a.name,
    'personen', a.personen,
    'abgemeldet_am', a.abgemeldet_am,
    'vorbei', v.datum < (now() at time zone 'Europe/Berlin')::date,
    'veranstaltung', jsonb_build_object(
      'id', v.id, 'slug', v.slug, 'titel', v.titel, 'datum', v.datum,
      'uhrzeit', v.uhrzeit, 'ort', v.ort, 'adresse', v.adresse))
  from public.veranstaltung_anmeldungen a
  join public.veranstaltungen v on v.id = a.veranstaltung_id
  where a.abmelde_token = p_token
$$;
revoke execute on function public.veranstaltung_anmeldung_per_token(uuid) from public;
grant execute on function public.veranstaltung_anmeldung_per_token(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) Abmelden (Link aus der Mail oder Button im Partner-Portal)
--    Bis einschließlich zum Veranstaltungstag möglich. Ein zweiter Klick
--    meldet "schon abgemeldet" statt eines Fehlers.
-- ---------------------------------------------------------------------
create or replace function public.veranstaltung_abmelden(p_token uuid)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  a public.veranstaltung_anmeldungen%rowtype;
  v public.veranstaltungen%rowtype;
begin
  select * into a from public.veranstaltung_anmeldungen
   where abmelde_token = p_token
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'grund', 'unbekannt');
  end if;
  select * into v from public.veranstaltungen where id = a.veranstaltung_id;

  if a.abgemeldet_am is not null then
    return jsonb_build_object('ok', true, 'schon', true, 'abgemeldet_am', a.abgemeldet_am);
  end if;
  if v.datum < (now() at time zone 'Europe/Berlin')::date then
    return jsonb_build_object('ok', false, 'grund', 'vorbei');
  end if;

  update public.veranstaltung_anmeldungen
     set abgemeldet_am = now()
   where id = a.id
  returning abgemeldet_am into a.abgemeldet_am;

  return jsonb_build_object(
    'ok', true,
    'schon', false,
    'anmeldung', jsonb_build_object(
      'firma', a.firma, 'name', a.name, 'email', a.email, 'telefon', a.telefon,
      'personen', a.personen, 'begleitpersonen', a.begleitpersonen,
      'partner_id', a.partner_id, 'abgemeldet_am', a.abgemeldet_am),
    'veranstaltung', jsonb_build_object(
      'id', v.id, 'slug', v.slug, 'titel', v.titel, 'datum', v.datum,
      'uhrzeit', v.uhrzeit, 'ort', v.ort, 'adresse', v.adresse));
end $$;
revoke execute on function public.veranstaltung_abmelden(uuid) from public;
grant execute on function public.veranstaltung_abmelden(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Zurücknehmen (falls nötig):
--   drop function if exists public.veranstaltung_abmelden(uuid);
--   drop function if exists public.veranstaltung_anmeldung_per_token(uuid);
--   drop policy if exists "va_anmeldung_partner_select" on public.veranstaltung_anmeldungen;
--   (Insert-Policy und Anzahl-Funktion wieder wie in veranstaltung-anmeldungen.sql)
--   alter table public.veranstaltung_anmeldungen
--     drop column if exists erinnert_am, drop column if exists abgemeldet_am,
--     drop column if exists abmelde_token, drop column if exists partner_id;
-- =====================================================================
