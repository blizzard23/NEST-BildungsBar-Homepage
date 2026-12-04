-- =====================================================================
-- NEST Explore – Termin-Alarm für Partnerunternehmen
--
-- Partner legen im Partner-Login fest, welche NEST-Explore-Termine für sie
-- interessant sind: Schulform, Abschluss, Jahrgang und Ort. Jeder Termin auf
-- nest-explore.de trägt dieselben Angaben. Wird ein Termin veröffentlicht
-- (im Admin-Portal von nest-explore.de gespeichert), bekommen alle Partner,
-- deren Kriterien passen, automatisch eine E-Mail – mit ihrem Gutscheincode,
-- falls sie noch einen offenen haben.
--
-- Bausteine:
--   1) messe_termine: neue Spalten schulform, abschluesse, jahrgaenge
--   2) explore_suchprofile: Kriterien je Partner-Konto (RLS: nur eigene Zeile)
--   3) explore_benachrichtigungen: Protokoll, wer zu welchem Termin informiert
--      wurde. Pro Termin und Partner höchstens eine Mail.
--   4) explore_termin_alarm(termin, vormerken): passende Partner finden,
--      Gutschein heraussuchen, Versand vormerken (nur Admin)
--   5) explore_termin_alarm_ergebnis(id, ok, fehler): Versand protokollieren
--   6) explore_termin_alarm_abmelden(token): Abmelde-Link aus der Mail
--
-- Die erlaubten Werte stehen in explore_erlaubt() und müssen zu
-- lib/exploreKriterien.js (Partner-Login) und lib/explore-kriterien.js
-- (nest-explore.de) passen.
--
-- Abhängigkeit: explore-jahresgutscheine.sql (Migration messe_jahresgutscheine)
-- und partner-kooperation.sql (Migration partner_kooperation) müssen vorher
-- eingespielt sein (explore_jahresgutschein_ausstellen & Co.).
--
-- Im Supabase-Projekt als Migration `explore_termin_alarm` eingespielt.
-- Die Datei ist idempotent und kann erneut ausgeführt werden.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) Erlaubte Werte (Schlüssel, die Beschriftungen stehen im Frontend)
-- ---------------------------------------------------------------------
create or replace function public.explore_erlaubt(p_feld text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_feld
    when 'schulform' then array['hauptschule', 'realschule', 'sekundarschule', 'gesamtschule',
                                'gymnasium', 'foerderschule', 'berufskolleg', 'weiterbildung']
    when 'abschluss' then array['esa', 'eesa', 'msa', 'fhr', 'abitur']
    when 'jahrgang'  then array['8', '9', '10', '11', '12', '13', 'kurs']
    else array[]::text[]
  end
$$;

-- Orte im Suchprofil: höchstens 20, jeder 1 bis 60 Zeichen
create or replace function public.explore_orte_ok(p_orte text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p_orte), 0) <= 20
     and not exists (select 1 from unnest(p_orte) o where length(trim(coalesce(o, ''))) not between 1 and 60)
$$;

-- ---------------------------------------------------------------------
-- 1) Zielgruppe am Termin
-- ---------------------------------------------------------------------
alter table public.messe_termine
  add column if not exists schulform text,
  add column if not exists abschluesse text[] not null default '{}',
  add column if not exists jahrgaenge text[] not null default '{}';

alter table public.messe_termine drop constraint if exists messe_termine_schulform_check;
alter table public.messe_termine add constraint messe_termine_schulform_check
  check (schulform is null or schulform = any (public.explore_erlaubt('schulform')));
alter table public.messe_termine drop constraint if exists messe_termine_abschluesse_check;
alter table public.messe_termine add constraint messe_termine_abschluesse_check
  check (abschluesse <@ public.explore_erlaubt('abschluss'));
alter table public.messe_termine drop constraint if exists messe_termine_jahrgaenge_check;
alter table public.messe_termine add constraint messe_termine_jahrgaenge_check
  check (jahrgaenge <@ public.explore_erlaubt('jahrgang'));

-- ---------------------------------------------------------------------
-- 2) Suchprofile der Partner
-- ---------------------------------------------------------------------
create table if not exists public.explore_suchprofile (
  partner_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  aktiv         boolean not null default true,
  schulformen   text[]  not null default '{}',
  abschluesse   text[]  not null default '{}',
  jahrgaenge    text[]  not null default '{}',
  orte          text[]  not null default '{}',
  -- für den Abmelde-Link in der Mail (ohne Login)
  abmelde_token uuid    not null default gen_random_uuid() unique,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint explore_suchprofile_schulformen_check check (schulformen <@ public.explore_erlaubt('schulform')),
  constraint explore_suchprofile_abschluesse_check check (abschluesse <@ public.explore_erlaubt('abschluss')),
  constraint explore_suchprofile_jahrgaenge_check  check (jahrgaenge  <@ public.explore_erlaubt('jahrgang')),
  constraint explore_suchprofile_orte_check        check (public.explore_orte_ok(orte))
);
comment on table public.explore_suchprofile is
  'NEST Explore Termin-Alarm: Kriterien je Partner-Konto (leere Liste = egal). Gepflegt im Partner-Login.';

create or replace function public.explore_suchprofil_stempel() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists explore_suchprofile_stempel on public.explore_suchprofile;
create trigger explore_suchprofile_stempel before update on public.explore_suchprofile
  for each row execute function public.explore_suchprofil_stempel();

alter table public.explore_suchprofile enable row level security;
revoke all on public.explore_suchprofile from anon;

drop policy if exists "explore_suchprofile_select" on public.explore_suchprofile;
create policy "explore_suchprofile_select" on public.explore_suchprofile
  for select to authenticated
  using (partner_id = auth.uid() or public.ist_nest_admin());
drop policy if exists "explore_suchprofile_insert" on public.explore_suchprofile;
create policy "explore_suchprofile_insert" on public.explore_suchprofile
  for insert to authenticated
  with check (partner_id = auth.uid());
drop policy if exists "explore_suchprofile_update" on public.explore_suchprofile;
create policy "explore_suchprofile_update" on public.explore_suchprofile
  for update to authenticated
  using (partner_id = auth.uid())
  with check (partner_id = auth.uid());
drop policy if exists "explore_suchprofile_delete" on public.explore_suchprofile;
create policy "explore_suchprofile_delete" on public.explore_suchprofile
  for delete to authenticated
  using (partner_id = auth.uid());

-- ---------------------------------------------------------------------
-- 3) Protokoll der Benachrichtigungen
--    Schreiben nur über die Funktionen unten (security definer).
-- ---------------------------------------------------------------------
create table if not exists public.explore_benachrichtigungen (
  id              uuid primary key default gen_random_uuid(),
  termin_id       uuid not null references public.messe_termine(id) on delete cascade,
  partner_id      uuid not null references auth.users(id) on delete cascade,
  email           text not null,
  firma           text,
  gutschein_id    uuid references public.messe_gutscheine(id) on delete set null,
  gutschein_code  text,
  status          text not null default 'vorgemerkt'
                  check (status in ('vorgemerkt', 'gesendet', 'fehler')),
  fehler          text,
  created_at      timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now(),
  gesendet_am     timestamptz,
  unique (termin_id, partner_id)
);
comment on table public.explore_benachrichtigungen is
  'NEST Explore Termin-Alarm: wer wann zu welchem Termin per E-Mail informiert wurde (höchstens einmal je Termin).';

alter table public.explore_benachrichtigungen enable row level security;
revoke all on public.explore_benachrichtigungen from anon;
revoke insert, update, delete on public.explore_benachrichtigungen from authenticated;

drop policy if exists "explore_benachrichtigungen_select" on public.explore_benachrichtigungen;
create policy "explore_benachrichtigungen_select" on public.explore_benachrichtigungen
  for select to authenticated
  using (partner_id = auth.uid() or public.ist_nest_admin());

-- ---------------------------------------------------------------------
-- 4) Abgleich Termin ↔ Suchprofil
-- ---------------------------------------------------------------------

-- Ort: leere Liste = alle Orte. Sonst muss der Ort des Termins mit einem der
-- gewählten Orte beginnen, z. B. passt „Wuppertal" auf „Wuppertal-Oberbarmen".
create or replace function public.explore_ort_passt(p_ort text, p_orte text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p_orte), 0) = 0 or exists (
    select 1
      from unnest(p_orte) as o(name),
           lateral (select lower(trim(coalesce(p_ort, ''))) as t, lower(trim(coalesce(o.name, ''))) as w) x
     where x.w <> ''
       and left(x.t, length(x.w)) = x.w
       and substr(x.t, length(x.w) + 1, 1) in ('', '-', ' ', ',', '/', '(')
  )
$$;

-- Passen Termin und Kriterien zusammen? Leere Kriterien-Liste = egal.
-- Fehlt am Termin eine Angabe, nach der der Partner filtert, passt er nicht.
create or replace function public.explore_profil_passt(
  p public.explore_suchprofile, t public.messe_termine
) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(
        (cardinality(p.schulformen) = 0 or t.schulform = any (p.schulformen))
    and (cardinality(p.abschluesse) = 0 or t.abschluesse && p.abschluesse)
    and (cardinality(p.jahrgaenge)  = 0 or t.jahrgaenge  && p.jahrgaenge)
    and public.explore_ort_passt(t.ort, p.orte),
    false)
$$;

-- Passende Partner zu einem Termin. Mit p_vormerken = false nur eine
-- Vorschau (keine Seiteneffekte). Mit p_vormerken = true wird für jeden noch
-- nicht informierten Partner ein Eintrag „vorgemerkt" angelegt und sein
-- Gutschein herausgesucht; die Liste geht an die Route, die die Mails
-- verschickt und das Ergebnis über explore_termin_alarm_ergebnis meldet.
--
-- Gemeldet werden nur kommende Termine mit freien Plätzen und vollständiger
-- Zielgruppe (Schulform, Abschluss, Jahrgang). Partner, die den Termin schon
-- gebucht haben oder schon informiert wurden, werden übersprungen.
--
-- p_max begrenzt, wie viele Empfänger pro Aufruf vorgemerkt werden (der
-- Mailversand läuft nacheinander, Resend erlaubt nur wenige Mails pro
-- Sekunde). `weitere` in der Antwort sagt, wie viele noch offen sind – die
-- Route ruft dann einfach erneut auf.
drop function if exists public.explore_termin_alarm(uuid, boolean);
create or replace function public.explore_termin_alarm(
  p_termin_id uuid, p_vormerken boolean default false, p_max int default 25
)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  t messe_termine%rowtype;
  r record;
  g messe_gutscheine%rowtype;
  v_jahr int;
  v_bid uuid;
  v_grund text;
  v_stand jsonb;
  v_passend int := 0;
  v_informiert int := 0;
  v_gebucht int := 0;
  v_weitere int := 0;
  v_vorgemerkt int := 0;
  v_liste jsonb := '[]'::jsonb;
begin
  if not public.ist_nest_admin() then raise exception 'kein_admin'; end if;

  select * into t from messe_termine where id = p_termin_id;
  if not found then raise exception 'termin_unbekannt'; end if;

  v_grund := case
    when t.datum < explore_heute() then 'vergangen'
    when t.plaetze > 0 and t.belegt >= t.plaetze then 'ausgebucht'
    when t.schulform is null or cardinality(t.abschluesse) = 0 or cardinality(t.jahrgaenge) = 0
      then 'angaben_fehlen'
  end;

  if v_grund is null then
    v_jahr := extract(year from t.datum)::int;

    for r in
      select p.*, u.email::text as konto_email,
             coalesce(nullif(trim(u.raw_user_meta_data ->> 'firma'), ''), u.email::text) as firma
        from explore_suchprofile p
        join auth.users u on u.id = p.partner_id
       where p.aktiv
         and u.email_confirmed_at is not null
         and coalesce(u.email, '') <> ''
         and coalesce(u.email, '') <> 'info@nest-bildungsbar.de'
         and explore_profil_passt(p, t)
       order by lower(coalesce(nullif(trim(u.raw_user_meta_data ->> 'firma'), ''), u.email::text))
    loop
      v_passend := v_passend + 1;

      -- schon informiert (oder gerade in Arbeit)?
      if exists (
        select 1 from explore_benachrichtigungen b
         where b.termin_id = t.id and b.partner_id = r.partner_id
           and (b.status = 'gesendet'
                or (b.status = 'vorgemerkt' and b.aktualisiert_am > now() - interval '15 minutes'))
      ) then
        v_informiert := v_informiert + 1;
        continue;
      end if;

      -- schon gebucht? (gleiche Adresse bzw. Firmen-Domain oder gleicher Firmenname)
      if exists (
        select 1 from messe_buchungen mb
         where mb.termin_id = t.id and coalesce(mb.status, '') <> 'abgelehnt'
           and (explore_email_passt(r.konto_email, mb.email)
                or lower(trim(coalesce(mb.unternehmen, ''))) = lower(trim(r.firma)))
      ) then
        v_gebucht := v_gebucht + 1;
        continue;
      end if;

      if not p_vormerken then
        v_liste := v_liste || jsonb_build_object('partner_id', r.partner_id, 'firma', r.firma, 'email', r.konto_email);
        continue;
      end if;

      if v_vorgemerkt >= greatest(coalesce(p_max, 25), 1) then
        v_weitere := v_weitere + 1;
        continue;
      end if;

      -- Gutschein: zuerst ein offener Jahresgutschein des Partnerunternehmens
      -- für das Jahr des Termins (fehlende Codes werden ausgestellt), sonst
      -- ein offener Einzelcode, der dem Konto bzw. der Firma zugeordnet ist.
      g := null;
      v_stand := null;
      if v_jahr = any (explore_gutscheinjahre()) then
        g := explore_jahresgutschein_ausstellen(r.partner_id, v_jahr);
        if g.id is not null and explore_gutschein_sperrgrund(g, r.konto_email, t.datum) is not null then
          g := null;
        end if;
        if g.id is not null then
          v_stand := explore_konto_gutscheinstand(r.partner_id, v_jahr);
        end if;
      end if;
      if g.id is null then
        select * into g from messe_gutscheine mg
         where mg.art = 'einzeln' and mg.eingeloest_am is null and not mg.gesperrt
           and (mg.partner_id = r.partner_id
                or lower(trim(coalesce(mg.unternehmen, ''))) = lower(trim(r.firma)))
         order by mg.rabatt desc, mg.created_at
         limit 1;
      end if;

      -- Vormerken. Ein bereits gesendeter oder gerade vorgemerkter Eintrag
      -- wird nicht angefasst (zwei gleichzeitige Aufrufe senden nicht doppelt).
      v_bid := null;
      insert into explore_benachrichtigungen as b
        (termin_id, partner_id, email, firma, gutschein_id, gutschein_code, status)
      values
        (t.id, r.partner_id, r.konto_email, r.firma, g.id, g.code, 'vorgemerkt')
      on conflict (termin_id, partner_id) do update
        set email = excluded.email, firma = excluded.firma,
            gutschein_id = excluded.gutschein_id, gutschein_code = excluded.gutschein_code,
            status = 'vorgemerkt', fehler = null, aktualisiert_am = now()
        where b.status = 'fehler'
           or (b.status = 'vorgemerkt' and b.aktualisiert_am <= now() - interval '15 minutes')
      returning b.id into v_bid;

      if v_bid is null then
        v_informiert := v_informiert + 1;
        continue;
      end if;
      v_vorgemerkt := v_vorgemerkt + 1;

      v_liste := v_liste || jsonb_build_object(
        'id', v_bid,
        'partner_id', r.partner_id,
        'firma', r.firma,
        'email', r.konto_email,
        -- Jahresgutscheine lassen sich mit jeder Adresse dieser Firmen-Domain
        -- einlösen; bei Freemail-Adressen nur mit genau der Konto-Adresse.
        'firmen_domain', (select case when d is null or explore_freemail(d) then null else d end
                            from (select lower(substring(r.konto_email from '@([^@\s]+)$')) as d) x),
        'abmelde_token', r.abmelde_token,
        'gutschein', case when g.id is null then null else jsonb_build_object(
          'code', g.code,
          'rabatt', g.rabatt,
          'art', g.art,
          'jahr', g.jahr,
          'nummer', g.nummer,
          'gueltig_bis', case when g.art = 'jahresgutschein' then make_date(g.jahr, 12, 31) end,
          -- Jahresgutschein: kostenfreie Plätze im Jahr und davon noch offen
          'kontingent', (v_stand ->> 'kontingent')::int,
          'offen', (v_stand ->> 'offen')::int
        ) end
      );
    end loop;
  end if;

  return jsonb_build_object(
    'termin', jsonb_build_object(
      'id', t.id, 'schule', t.schule, 'ort', t.ort, 'datum', t.datum,
      'uhrzeit', t.uhrzeit, 'endzeit', t.endzeit, 'schueler', t.schueler, 'klassen', t.klassen,
      'plaetze', t.plaetze, 'belegt', t.belegt,
      'schulform', t.schulform, 'abschluesse', to_jsonb(t.abschluesse), 'jahrgaenge', to_jsonb(t.jahrgaenge)
    ),
    'grund', v_grund,
    'passend', v_passend,
    'bereits_informiert', v_informiert,
    'bereits_gebucht', v_gebucht,
    'weitere', v_weitere,
    'empfaenger', v_liste
  );
end $$;
revoke execute on function public.explore_termin_alarm(uuid, boolean, int) from public, anon;
grant execute on function public.explore_termin_alarm(uuid, boolean, int) to authenticated;

-- Ergebnis des Versands eintragen
create or replace function public.explore_termin_alarm_ergebnis(p_id uuid, p_ok boolean, p_fehler text default null)
returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.ist_nest_admin() then raise exception 'kein_admin'; end if;
  update explore_benachrichtigungen
     set status = case when p_ok then 'gesendet' else 'fehler' end,
         fehler = case when p_ok then null else left(coalesce(p_fehler, 'unbekannter Fehler'), 500) end,
         gesendet_am = case when p_ok then now() else gesendet_am end,
         aktualisiert_am = now()
   where id = p_id and status = 'vorgemerkt';
end $$;
revoke execute on function public.explore_termin_alarm_ergebnis(uuid, boolean, text) from public, anon;
grant execute on function public.explore_termin_alarm_ergebnis(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Abmelde-Link aus der Mail (ohne Login, nur mit dem Token)
-- ---------------------------------------------------------------------
create or replace function public.explore_termin_alarm_abmelden(p_token uuid)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_firma text;
begin
  update explore_suchprofile p
     set aktiv = false
    from auth.users u
   where p.abmelde_token = p_token and u.id = p.partner_id
  returning coalesce(nullif(trim(u.raw_user_meta_data ->> 'firma'), ''), 'euer Unternehmen') into v_firma;
  if v_firma is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'firma', v_firma);
end $$;
revoke execute on function public.explore_termin_alarm_abmelden(uuid) from public;
grant execute on function public.explore_termin_alarm_abmelden(uuid) to anon, authenticated;

-- Interne Hilfsfunktionen nicht von außen aufrufbar
revoke execute on function public.explore_profil_passt(public.explore_suchprofile, public.messe_termine) from public, anon;
grant execute on function public.explore_profil_passt(public.explore_suchprofile, public.messe_termine) to authenticated;

-- ---------------------------------------------------------------------
-- Zurücknehmen (falls nötig):
--   drop function if exists public.explore_termin_alarm_abmelden(uuid);
--   drop function if exists public.explore_termin_alarm_ergebnis(uuid, boolean, text);
--   drop function if exists public.explore_termin_alarm(uuid, boolean, int);
--   drop function if exists public.explore_profil_passt(public.explore_suchprofile, public.messe_termine);
--   drop function if exists public.explore_ort_passt(text, text[]);
--   drop table if exists public.explore_benachrichtigungen;
--   drop table if exists public.explore_suchprofile;
--   drop function if exists public.explore_suchprofil_stempel();
--   alter table public.messe_termine drop column if exists schulform,
--     drop column if exists abschluesse, drop column if exists jahrgaenge;
--   drop function if exists public.explore_orte_ok(text[]);
--   drop function if exists public.explore_erlaubt(text);
-- ---------------------------------------------------------------------
