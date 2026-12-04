-- =====================================================================
-- NEST-Partner: Kooperationsstufe und Anzahl der Jahresgutscheine
--
-- Wie viele kostenfreie NEST-Explore-Plätze ein Partner pro Jahr bekommt,
-- hängt von der Kooperation ab:
--
--   Kleine Kooperation   1 Gutschein
--   Mittlere Kooperation 2 Gutscheine
--   Große Kooperation    3 Gutscheine
--
-- Die Stufe kommt aus dem Vertriebscockpit (vertrieb_partner.beitrag), mit
-- denselben Grenzen wie stufe() in lib/vertriebOptionen.js: ab 160 € groß,
-- ab 130 € mittel, ab 70 € klein. Sonderbeiträge darunter (größer 0) zählen
-- wie eine kleine Kooperation. Ohne Beitrag gibt es keine Gutscheine. Im
-- Partner-Portal kann der Admin die Stufe je Partner von Hand festlegen.
--
-- Die Gutscheine gehören dem Partnerunternehmen, nicht dem einzelnen Login:
-- Registrieren sich mehrere Personen derselben Firma, teilen sie sich die
-- Codes. Ein Login wird über partner_konten einem Partnerunternehmen
-- zugeordnet. Automatisch bestätigt ist die Zuordnung nur, wenn die
-- E-Mail-Domain zum Unternehmen passt, sonst prüft der Admin sie.
--
-- Hier stehen nur Tabellen und Funktionen. Welche Unternehmen Partner sind,
-- ihre Beiträge und Domains gehören NICHT in dieses (öffentliche)
-- Repository, sondern nur in die Datenbank.
--
-- Abhängigkeiten: vertrieb.sql und explore-jahresgutscheine.sql müssen
-- vorher eingespielt sein, explore-termin-alarm.sql danach (erneut).
-- Im Supabase-Projekt als Migration `partner_kooperation` eingespielt.
-- Die Datei ist idempotent und kann erneut ausgeführt werden.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Stufe und Kontingent
-- ---------------------------------------------------------------------

-- Kooperationsstufe aus dem Jahresbeitrag (wie stufe() im Vertriebscockpit)
create or replace function public.partner_stufe(p_beitrag numeric) returns text
language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_beitrag, 0) <= 0 then null
    when p_beitrag >= 160 then 'gross'
    when p_beitrag >= 130 then 'mittel'
    when p_beitrag >= 70 then 'klein'
    else 'sonder'
  end
$$;

-- Kostenfreie NEST-Explore-Plätze pro Jahr je Stufe
create or replace function public.explore_kontingent_fuer_stufe(p_stufe text) returns integer
language sql immutable set search_path = '' as $$
  select case p_stufe
    when 'gross' then 3
    when 'mittel' then 2
    when 'klein' then 1
    when 'sonder' then 1
    else 0
  end
$$;

-- ---------------------------------------------------------------------
-- 2) Tabellen
-- ---------------------------------------------------------------------

-- Partnerunternehmen. Der Name ist der, unter dem das Unternehmen auch auf
-- NESTplay steht; er erscheint bei der Registrierung als Vorschlag.
create table if not exists public.partner_firmen (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(btrim(name)) between 1 and 200),
  -- Eintrag im Vertriebscockpit (Beitrag -> Stufe). Umbenennen im Cockpit
  -- wird übernommen; wird der Eintrag gelöscht, bleibt die Firma ohne Stufe.
  vertrieb_firma  text unique references public.vertrieb_partner(firma)
                    on update cascade on delete set null,
  -- Profil-ID auf NESTplay (games.user_id), für die Spiele im Partner-Portal
  nestplay_ref    uuid,
  -- E-Mail-Domains des Unternehmens (ohne Freemail): Wer sich mit so einer
  -- Adresse registriert, ist automatisch zugeordnet; mit jeder Adresse
  -- dieser Domains lassen sich die Gutscheine einlösen.
  domains         text[] not null default '{}',
  -- Von Hand festgelegte Stufe; null = aus dem Beitrag im Vertriebscockpit
  stufe           text check (stufe in ('klein', 'mittel', 'gross', 'keine')),
  aktiv           boolean not null default true,
  notiz           text check (length(notiz) <= 2000),
  erstellt_am     timestamptz not null default now(),
  geaendert_am    timestamptz not null default now()
);
create unique index if not exists partner_firmen_name_key on public.partner_firmen (lower(btrim(name)));

-- Welcher Login gehört zu welchem Partnerunternehmen?
create table if not exists public.partner_konten (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  firma_id      uuid references public.partner_firmen(id) on delete set null,
  -- false = vom Admin noch zu prüfen (E-Mail-Domain passt nicht)
  geprueft      boolean not null default false,
  quelle        text not null default 'registrierung'
                  check (quelle in ('registrierung', 'konto', 'abgleich', 'admin')),
  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now()
);
create index if not exists partner_konten_firma_idx on public.partner_konten (firma_id);

drop trigger if exists partner_firmen_geaendert on public.partner_firmen;
create trigger partner_firmen_geaendert
  before update on public.partner_firmen
  for each row execute function public.vertrieb_geaendert();
drop trigger if exists partner_konten_geaendert on public.partner_konten;
create trigger partner_konten_geaendert
  before update on public.partner_konten
  for each row execute function public.vertrieb_geaendert();

-- Nur über die Funktionen unten bzw. die Service-Role
alter table public.partner_firmen enable row level security;
alter table public.partner_konten enable row level security;
revoke all on public.partner_firmen from anon, authenticated;
revoke all on public.partner_konten from anon, authenticated;

-- Neuer Partner im Vertriebscockpit (Beitrag > 0): Partnerunternehmen
-- anlegen, damit es bei der Registrierung vorgeschlagen wird.
create or replace function public.vertrieb_partner_firma_anlegen()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.beitrag, 0) > 0
     and not exists (select 1 from partner_firmen where vertrieb_firma = new.firma) then
    insert into partner_firmen (name, vertrieb_firma)
    select new.firma, new.firma
     where not exists (select 1 from partner_firmen where lower(btrim(name)) = lower(btrim(new.firma)));
  end if;
  return new;
end $$;
revoke all on function public.vertrieb_partner_firma_anlegen() from public, anon, authenticated;

drop trigger if exists vertrieb_partner_firma_anlegen on public.vertrieb_partner;
create trigger vertrieb_partner_firma_anlegen
  after insert or update of beitrag on public.vertrieb_partner
  for each row execute function public.vertrieb_partner_firma_anlegen();

-- ---------------------------------------------------------------------
-- 3) Jahresgutscheine gehören dem Partnerunternehmen
-- ---------------------------------------------------------------------
alter table public.messe_gutscheine
  add column if not exists partner_firma uuid references public.partner_firmen(id) on delete set null,
  add column if not exists nummer integer;

-- Codes aus der Zeit „ein Code pro Login": Nummer 1 und, wenn der Login
-- inzwischen einem Partner zugeordnet ist, diesem Partner.
update public.messe_gutscheine set nummer = 1
 where art = 'jahresgutschein' and nummer is null;
update public.messe_gutscheine g set partner_firma = k.firma_id
  from public.partner_konten k
 where g.art = 'jahresgutschein' and g.partner_firma is null
   and k.user_id = g.partner_id and k.firma_id is not null and k.geprueft
   and not exists (select 1 from public.messe_gutscheine x
                    where x.art = 'jahresgutschein' and x.partner_firma = k.firma_id
                      and x.jahr = g.jahr and x.nummer = g.nummer);

alter table public.messe_gutscheine drop constraint if exists messe_gutscheine_nummer_check;
alter table public.messe_gutscheine add constraint messe_gutscheine_nummer_check
  check (art <> 'jahresgutschein' or nummer between 1 and 10);

-- Statt „ein Code pro Login und Jahr": Nummer 1 bis n pro Partner und Jahr
drop index if exists public.messe_gutscheine_partner_jahr_key;
create unique index if not exists messe_gutscheine_firma_jahr_nr_key
  on public.messe_gutscheine (partner_firma, jahr, nummer) where art = 'jahresgutschein';
create index if not exists messe_gutscheine_partner_id_idx
  on public.messe_gutscheine (partner_id) where art = 'jahresgutschein';

-- ---------------------------------------------------------------------
-- 4) Hilfsfunktionen
-- ---------------------------------------------------------------------

-- Stufe eines Partners: von Hand gesetzt, sonst aus dem Beitrag. null = keine
create or replace function public.explore_partner_stufe(p_firma uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when pf.stufe = 'keine' then null
              else coalesce(pf.stufe, partner_stufe(vp.beitrag)) end
    from partner_firmen pf
    left join vertrieb_partner vp on vp.firma = pf.vertrieb_firma
   where pf.id = p_firma
$$;

-- Kostenfreie Plätze pro Jahr; 0 für inaktive oder unbekannte Partner
create or replace function public.explore_partner_kontingent(p_firma uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((
    select explore_kontingent_fuer_stufe(explore_partner_stufe(pf.id))
      from partner_firmen pf where pf.id = p_firma and pf.aktiv
  ), 0)
$$;

-- Partnerunternehmen eines Logins (nur bestätigte Zuordnung, aktive Firma)
create or replace function public.explore_konto_firma(p_user uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select k.firma_id
    from partner_konten k
    join partner_firmen pf on pf.id = k.firma_id and pf.aktiv
    join auth.users u on u.id = k.user_id
   where k.user_id = p_user and k.geprueft
     and u.email_confirmed_at is not null
     and coalesce(u.email, '') <> 'info@nest-bildungsbar.de'
$$;

-- Darf mit dieser Adresse ein Gutschein des Partners eingelöst werden?
-- Genau die Adresse eines bestätigten Logins des Partners (bzw. dieselbe
-- Firmen-Domain), oder eine Adresse aus den Domains des Partners.
create or replace function public.explore_firma_email_passt(p_firma uuid, p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  with e as (
    select lower(trim(coalesce(p_email, ''))) as adr,
           lower(substring(trim(coalesce(p_email, '')) from '@([^@\s]+)$')) as dom
  )
  select exists (
      select 1 from partner_konten k join auth.users u on u.id = k.user_id
       where k.firma_id = p_firma and k.geprueft and u.email_confirmed_at is not null
         and explore_email_passt(u.email, p_email)
    )
    or exists (
      select 1 from partner_firmen pf, e
       where pf.id = p_firma and e.dom is not null and not explore_freemail(e.dom)
         and e.dom = any (pf.domains)
    )
$$;

-- Fehlende Jahresgutscheine eines Partners ausstellen (Nummer 1 bis
-- Kontingent) und alle Codes des Partners für das Jahr zurückgeben.
-- Ausgestellt wird nur für ausgegebene Jahre und nur, wenn mindestens ein
-- bestätigter Login zum Partner gehört.
create or replace function public.explore_jahresgutscheine_ausstellen(p_firma uuid, p_jahr int)
returns setof public.messe_gutscheine
language plpgsql volatile security definer set search_path = public as $$
declare
  pf partner_firmen%rowtype;
  v_kontingent int;
  v_konto uuid;
  v_email text;
  v_nr int;
  v_versuch int;
begin
  select * into pf from partner_firmen where id = p_firma;
  if found and pf.aktiv and p_jahr = any (explore_gutscheinjahre()) then
    v_kontingent := explore_partner_kontingent(pf.id);
    -- Login, für den die Codes vermerkt werden (der älteste bestätigte)
    select k.user_id, u.email::text into v_konto, v_email
      from partner_konten k join auth.users u on u.id = k.user_id
     where k.firma_id = pf.id and k.geprueft and u.email_confirmed_at is not null
       and coalesce(u.email, '') <> 'info@nest-bildungsbar.de'
     order by k.erstellt_am, u.created_at
     limit 1;

    if v_konto is not null then
      for v_nr in 1 .. v_kontingent loop
        continue when exists (
          select 1 from messe_gutscheine
           where art = 'jahresgutschein' and partner_firma = pf.id and jahr = p_jahr and nummer = v_nr);
        v_versuch := 0;
        loop
          begin
            insert into messe_gutscheine (code, rabatt, art, jahr, nummer, partner_firma, partner_id, unternehmen, notiz)
            values (explore_code_neu(p_jahr), 100, 'jahresgutschein', p_jahr, v_nr, pf.id, v_konto, pf.name,
                    'Jahresgutschein ' || p_jahr || ' Nr. ' || v_nr || ' für ' || pf.name
                      || ' (Partner-Zugang ' || v_email || '), nicht übertragbar')
            on conflict (partner_firma, jahr, nummer) where art = 'jahresgutschein' do nothing;
            exit;
          exception when unique_violation then
            -- Zufallscode gibt es schon (sehr unwahrscheinlich): neuer Versuch
            v_versuch := v_versuch + 1;
            if v_versuch >= 5 then raise; end if;
          end;
        end loop;
      end loop;
    end if;
  end if;

  return query
    select * from messe_gutscheine
     where art = 'jahresgutschein' and partner_firma = p_firma and jahr = p_jahr
     order by nummer;
end $$;

-- Für einen Login: den ersten noch offenen Jahresgutschein seines Partners
-- (stellt fehlende Codes aus). null, wenn keiner mehr offen ist. Wird vom
-- Termin-Alarm genutzt; Signatur wie bisher.
create or replace function public.explore_jahresgutschein_ausstellen(p_user uuid, p_jahr int)
returns public.messe_gutscheine
language plpgsql volatile security definer set search_path = public as $$
declare
  v_firma uuid := explore_konto_firma(p_user);
  g messe_gutscheine%rowtype;
begin
  if v_firma is null then return null; end if;
  for g in select * from explore_jahresgutscheine_ausstellen(v_firma, p_jahr) loop
    if explore_gutschein_sperrgrund(g, null, null) is null then return g; end if;
  end loop;
  return null;
end $$;

-- Stand für einen Login und ein Jahr: Kontingent und noch offene Codes
create or replace function public.explore_konto_gutscheinstand(p_user uuid, p_jahr int) returns jsonb
language sql stable security definer set search_path = public as $$
  with f as (select explore_konto_firma(p_user) as id)
  select jsonb_build_object(
    'kontingent', coalesce(explore_partner_kontingent(f.id), 0),
    'offen', (select count(*) from messe_gutscheine g
               where f.id is not null and g.art = 'jahresgutschein' and g.partner_firma = f.id
                 and g.jahr = p_jahr and explore_gutschein_sperrgrund(g, null, null) is null)
  ) from f
$$;

-- Warum lässt sich ein Code gerade nicht einlösen? null = alles in Ordnung.
-- Neu gegenüber explore-jahresgutscheine.sql: Jahresgutscheine gehören dem
-- Partnerunternehmen; Codes über dem Kontingent (z. B. nach einer kleineren
-- Kooperation) sind gesperrt ('kein_kontingent'). Dauergutscheine gelten nur
-- mit einer Adresse ihrer Domain ('falsche_domain').
create or replace function public.explore_gutschein_sperrgrund(
  p_g public.messe_gutscheine, p_email text, p_termin_datum date
) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_jahre int[] := explore_gutscheinjahre();
begin
  if p_g.id is null then return 'unbekannt'; end if;
  -- Dauergutschein: kein Ablauf, beliebig oft einlösbar, aber nur mit einer
  -- E-Mail-Adresse der hinterlegten Domain.
  if p_g.art = 'dauergutschein' then
    if p_g.gesperrt then return 'gesperrt'; end if;
    if p_email is not null
       and lower(substring(trim(p_email) from '@([^@\s]+)$')) is distinct from p_g.domain then
      return 'falsche_domain';
    end if;
    return null;
  end if;
  if p_g.eingeloest_am is not null then return 'eingeloest'; end if;
  if p_g.gesperrt then return 'gesperrt'; end if;
  if p_g.art = 'jahresgutschein' then
    if not (p_g.jahr = any (v_jahre)) then
      return case when cardinality(v_jahre) > 0 and p_g.jahr > v_jahre[cardinality(v_jahre)]
                  then 'noch_nicht_gueltig' else 'abgelaufen' end;
    end if;
    if p_termin_datum is not null and extract(year from p_termin_datum)::int <> p_g.jahr then
      return 'anderes_jahr';
    end if;
    -- Partner gelöscht: Der Code ist an niemanden mehr gebunden und verfällt.
    if p_g.partner_firma is null then return 'nicht_uebertragbar'; end if;
    if coalesce(p_g.nummer, 1) > explore_partner_kontingent(p_g.partner_firma) then
      return 'kein_kontingent';
    end if;
    if p_email is not null and not explore_firma_email_passt(p_g.partner_firma, p_email) then
      return 'nicht_uebertragbar';
    end if;
  end if;
  return null;
end $$;

-- Login einem Partnerunternehmen zuordnen (Registrierung bzw. Konto-Seite).
-- Bestätigt ist die Zuordnung sofort, wenn die E-Mail-Domain zu den Domains
-- des Partners gehört; sonst prüft der Admin. Eine bereits bestätigte
-- Zuordnung zum selben Partner bleibt bestätigt.
create or replace function public.partner_konto_verknuepfen(p_user uuid, p_firma uuid, p_quelle text default 'registrierung')
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_email text;
  v_dom text;
  v_geprueft boolean;
begin
  select u.email::text into v_email from auth.users u where u.id = p_user;
  if not found or coalesce(v_email, '') = 'info@nest-bildungsbar.de' then
    return jsonb_build_object('ok', false, 'grund', 'konto');
  end if;
  if not exists (select 1 from partner_firmen where id = p_firma and aktiv) then
    return jsonb_build_object('ok', false, 'grund', 'partner');
  end if;

  v_dom := lower(substring(v_email from '@([^@\s]+)$'));
  v_geprueft := v_dom is not null and not explore_freemail(v_dom)
                and exists (select 1 from partner_firmen where id = p_firma and v_dom = any (domains));

  insert into partner_konten as k (user_id, firma_id, geprueft, quelle)
  values (p_user, p_firma, v_geprueft,
          case when p_quelle in ('registrierung', 'konto') then p_quelle else 'registrierung' end)
  on conflict (user_id) do update
    set geprueft = excluded.geprueft or (k.geprueft and k.firma_id is not distinct from excluded.firma_id),
        quelle = case when k.firma_id is not distinct from excluded.firma_id then k.quelle else excluded.quelle end,
        firma_id = excluded.firma_id
  returning k.geprueft into v_geprueft;

  return jsonb_build_object('ok', true, 'geprueft', v_geprueft);
end $$;

revoke execute on function public.explore_partner_stufe(uuid) from public, anon, authenticated;
revoke execute on function public.explore_partner_kontingent(uuid) from public, anon, authenticated;
revoke execute on function public.explore_konto_firma(uuid) from public, anon, authenticated;
revoke execute on function public.explore_firma_email_passt(uuid, text) from public, anon, authenticated;
revoke execute on function public.explore_jahresgutscheine_ausstellen(uuid, int) from public, anon, authenticated;
revoke execute on function public.explore_jahresgutschein_ausstellen(uuid, int) from public, anon, authenticated;
revoke execute on function public.explore_konto_gutscheinstand(uuid, int) from public, anon, authenticated;
revoke execute on function public.explore_gutschein_sperrgrund(public.messe_gutscheine, text, date) from public, anon, authenticated;
revoke execute on function public.partner_konto_verknuepfen(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.partner_konto_verknuepfen(uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------
-- 5) Registrierung: Vorschläge für den Firmennamen
--    Nur Name, ID und NESTplay-Profil – keine Beiträge oder Stufen.
-- ---------------------------------------------------------------------
create or replace function public.partner_firmen_vorschlaege() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', pf.id, 'name', pf.name, 'nestplay_ref', pf.nestplay_ref)
                            order by lower(pf.name)), '[]'::jsonb)
    from partner_firmen pf
   where pf.aktiv and explore_partner_kontingent(pf.id) > 0
$$;
revoke execute on function public.partner_firmen_vorschlaege() from public;
grant execute on function public.partner_firmen_vorschlaege() to anon, authenticated, service_role;

-- Konto-Seite: eigenen Login einem Partner zuordnen (gleiche Regeln wie
-- bei der Registrierung)
create or replace function public.mein_partner_waehlen(p_firma uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'nicht_angemeldet'; end if;
  if public.ist_nest_admin() then return jsonb_build_object('ok', false, 'grund', 'admin'); end if;
  return partner_konto_verknuepfen(auth.uid(), p_firma, 'konto');
end $$;
revoke execute on function public.mein_partner_waehlen(uuid) from public, anon;
grant execute on function public.mein_partner_waehlen(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6) Partner-Login: eigene Jahresgutscheine und Dauergutscheine der
--    eigenen E-Mail-Domain (auch für den Admin-Login)
-- ---------------------------------------------------------------------
create or replace function public.mein_explore_gutschein()
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_domain text;
  k partner_konten%rowtype;
  pf partner_firmen%rowtype;
  v_zuordnung text;
  v_kontingent int := 0;
  v_jahr int;
  g messe_gutscheine%rowtype;
  v_liste jsonb := '[]'::jsonb;
  v_dauer jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'nicht_angemeldet'; end if;

  select u.email::text into v_email from auth.users u where u.id = v_uid;
  v_domain := lower(substring(coalesce(v_email, '') from '@([^@\s]+)$'));

  -- Dauergutscheine für die Domain des Logins (z. B. das NEST-Team)
  if v_domain is not null and not explore_freemail(v_domain) then
    select coalesce(jsonb_agg(jsonb_build_object(
             'code', case when d.gesperrt then null else d.code end,
             'rabatt', d.rabatt,
             'domain', d.domain,
             'gesperrt', d.gesperrt,
             'genutzt', (select count(*) from messe_buchungen b
                          where upper(b.gutschein_code) = upper(d.code)
                            and coalesce(b.status, '') <> 'abgelehnt'))
           order by d.created_at), '[]'::jsonb)
      into v_dauer
      from messe_gutscheine d
     where d.art = 'dauergutschein' and d.domain = v_domain;
  end if;

  if public.ist_nest_admin() then
    return jsonb_build_object('admin', true, 'email', v_email, 'gutscheine', '[]'::jsonb, 'dauergutscheine', v_dauer);
  end if;

  select * into k from partner_konten where user_id = v_uid;
  if k.firma_id is not null then
    select * into pf from partner_firmen where id = k.firma_id;
  end if;
  v_zuordnung := case
    when pf.id is null or not pf.aktiv then 'keine'
    when not k.geprueft then 'pruefen'
    else 'ok' end;

  if v_zuordnung = 'ok' then
    v_kontingent := explore_partner_kontingent(pf.id);
    foreach v_jahr in array explore_gutscheinjahre() loop
      for g in select * from explore_jahresgutscheine_ausstellen(pf.id, v_jahr) loop
        -- Codes über dem Kontingent nur zeigen, wenn sie schon eingelöst sind
        continue when g.nummer > v_kontingent and g.eingeloest_am is null;
        v_liste := v_liste || jsonb_build_object(
          'jahr', g.jahr,
          'nummer', g.nummer,
          'rabatt', g.rabatt,
          -- Gesperrte Codes werden dem Unternehmen nicht angezeigt.
          'code', case when g.gesperrt then null else g.code end,
          'gesperrt', g.gesperrt,
          'eingeloest_am', g.eingeloest_am,
          'termin_text', (select b.termin_text from messe_buchungen b where b.id = g.buchung_id),
          'schule', (select b.schule from messe_buchungen b where b.id = g.buchung_id),
          'gueltig_bis', make_date(g.jahr, 12, 31)
        );
      end loop;
    end loop;
  end if;

  return jsonb_build_object(
    'email', v_email,
    'firmen_domain', case when v_domain is null or explore_freemail(v_domain) then null else v_domain end,
    'domains', case when v_zuordnung = 'ok' then to_jsonb(pf.domains) else '[]'::jsonb end,
    'zuordnung', v_zuordnung,
    'partner', case when pf.id is null then null else pf.name end,
    'stufe', case when v_zuordnung = 'ok' then explore_partner_stufe(pf.id) end,
    'kontingent', v_kontingent,
    'jahre', to_jsonb(explore_gutscheinjahre()),
    'gutscheine', v_liste,
    'dauergutscheine', v_dauer
  );
end $$;
revoke execute on function public.mein_explore_gutschein() from public, anon;
grant execute on function public.mein_explore_gutschein() to authenticated;

-- ---------------------------------------------------------------------
-- 7) Admin: Partner, Logins und Codes eines Jahres
--    Für ein ausgegebenes Jahr werden fehlende Codes dabei ausgestellt.
-- ---------------------------------------------------------------------
create or replace function public.admin_explore_jahresgutscheine(p_jahr int default null)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_jahre int[] := explore_gutscheinjahre();
  v_jahr int;
  v_firma uuid;
  v_firmen jsonb;
  v_ohne jsonb;
  v_verwaist jsonb;
  v_ohne_konto jsonb;
  v_auswahl jsonb;
  v_alle_jahre int[];
begin
  if not public.ist_nest_admin() then raise exception 'kein_admin'; end if;

  -- Standard: das laufende Jahr, sonst das erste ausgegebene Jahr
  v_jahr := coalesce(p_jahr,
    case when extract(year from explore_heute())::int = any (v_jahre)
         then extract(year from explore_heute())::int else v_jahre[1] end);

  if v_jahr = any (v_jahre) then
    for v_firma in
      select distinct k.firma_id from partner_konten k
       where k.firma_id is not null and k.geprueft
    loop
      perform explore_jahresgutscheine_ausstellen(v_firma, v_jahr);
    end loop;
  end if;

  -- Partner mit Login oder mit Codes in diesem Jahr
  select coalesce(jsonb_agg(f order by lower(f ->> 'name')), '[]'::jsonb) into v_firmen
    from (
      select jsonb_build_object(
        'id', pf.id,
        'name', pf.name,
        'aktiv', pf.aktiv,
        'stufe', explore_partner_stufe(pf.id),
        'stufe_manuell', pf.stufe,
        'stufe_cockpit', partner_stufe(vp.beitrag),
        'im_cockpit', vp.firma is not null,
        'kontingent', explore_partner_kontingent(pf.id),
        'domains', to_jsonb(pf.domains),
        'konten', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'user_id', u.id, 'email', u.email,
                   'firma', nullif(trim(u.raw_user_meta_data ->> 'firma'), ''),
                   'bestaetigt', u.email_confirmed_at is not null,
                   'geprueft', k.geprueft, 'quelle', k.quelle,
                   'registriert_am', u.created_at)
                 order by k.geprueft desc, u.created_at)
            from partner_konten k join auth.users u on u.id = k.user_id
           where k.firma_id = pf.id), '[]'::jsonb),
        'gutscheine', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'gutschein_id', g.id, 'nummer', g.nummer, 'code', g.code,
                   'gesperrt', g.gesperrt, 'ausgestellt_am', g.created_at,
                   'eingeloest_am', g.eingeloest_am, 'eingeloest_von', g.eingeloest_von,
                   'buchung_id', g.buchung_id, 'buchung_status', b.status, 'buchung_email', b.email,
                   'termin_text', b.termin_text, 'schule', b.schule, 'termin_datum', t.datum,
                   'ueber_kontingent', g.nummer > explore_partner_kontingent(pf.id))
                 order by g.nummer)
            from messe_gutscheine g
            left join messe_buchungen b on b.id = g.buchung_id
            left join messe_termine t on t.id = b.termin_id
           where g.art = 'jahresgutschein' and g.partner_firma = pf.id and g.jahr = v_jahr), '[]'::jsonb)
      ) as f
      from partner_firmen pf
      left join vertrieb_partner vp on vp.firma = pf.vertrieb_firma
      where exists (select 1 from partner_konten k where k.firma_id = pf.id)
         or exists (select 1 from messe_gutscheine g
                     where g.art = 'jahresgutschein' and g.partner_firma = pf.id and g.jahr = v_jahr)
    ) x;

  -- Logins ohne Partnerunternehmen
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', u.id, 'email', u.email,
           'firma', nullif(trim(u.raw_user_meta_data ->> 'firma'), ''),
           'bestaetigt', u.email_confirmed_at is not null,
           'registriert_am', u.created_at)
         order by lower(coalesce(nullif(trim(u.raw_user_meta_data ->> 'firma'), ''), u.email))), '[]'::jsonb)
    into v_ohne
    from auth.users u
    left join partner_konten k on k.user_id = u.id
   where coalesce(u.email, '') <> 'info@nest-bildungsbar.de'
     and (k.user_id is null or k.firma_id is null);

  -- Codes ohne Partner (Partner gelöscht oder aus der Zeit vor der Zuordnung)
  select coalesce(jsonb_agg(jsonb_build_object(
           'gutschein_id', g.id, 'nummer', g.nummer, 'code', g.code, 'firma', g.unternehmen,
           'gesperrt', g.gesperrt, 'eingeloest_am', g.eingeloest_am, 'eingeloest_von', g.eingeloest_von,
           'buchung_email', b.email, 'termin_text', b.termin_text, 'schule', b.schule)
         order by g.unternehmen, g.nummer), '[]'::jsonb)
    into v_verwaist
    from messe_gutscheine g
    left join messe_buchungen b on b.id = g.buchung_id
   where g.art = 'jahresgutschein' and g.jahr = v_jahr and g.partner_firma is null;

  -- Partner mit Kontingent, aber noch ohne bestätigten Login
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', pf.id, 'name', pf.name, 'stufe', explore_partner_stufe(pf.id),
           'kontingent', explore_partner_kontingent(pf.id))
         order by lower(pf.name)), '[]'::jsonb)
    into v_ohne_konto
    from partner_firmen pf
   where pf.aktiv and explore_partner_kontingent(pf.id) > 0
     and not exists (select 1 from partner_konten k where k.firma_id = pf.id and k.geprueft);

  -- Auswahl für die Zuordnung
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', pf.id, 'name', pf.name, 'aktiv', pf.aktiv,
           'kontingent', explore_partner_kontingent(pf.id))
         order by lower(pf.name)), '[]'::jsonb)
    into v_auswahl
    from partner_firmen pf;

  select array_agg(j order by j) into v_alle_jahre from (
    select distinct jahr as j from messe_gutscheine where art = 'jahresgutschein'
    union select unnest(v_jahre)
    union select v_jahr
  ) y;

  return jsonb_build_object(
    'jahr', v_jahr,
    'jahre', to_jsonb(coalesce(v_alle_jahre, '{}')),
    'ausgegeben', v_jahr = any (v_jahre),
    'firmen', v_firmen,
    'ohne_partner', v_ohne,
    'verwaist', v_verwaist,
    'partner_ohne_login', v_ohne_konto,
    'auswahl', v_auswahl
  );
end $$;
revoke execute on function public.admin_explore_jahresgutscheine(int) from public, anon;
grant execute on function public.admin_explore_jahresgutscheine(int) to authenticated;

-- Admin: Login einem Partner zuordnen und bestätigen (p_firma null = Zuordnung
-- entfernen). Die Firmen-Domain des Logins wird beim Partner hinterlegt,
-- damit weitere Logins mit dieser Domain automatisch zugeordnet sind.
create or replace function public.admin_partner_zuordnen(p_user uuid, p_firma uuid, p_domain_merken boolean default true)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_email text;
  v_dom text;
begin
  if not public.ist_nest_admin() then raise exception 'kein_admin'; end if;
  select u.email::text into v_email from auth.users u where u.id = p_user;
  if not found then raise exception 'konto_unbekannt'; end if;

  if p_firma is null then
    delete from partner_konten where user_id = p_user;
    return jsonb_build_object('ok', true);
  end if;
  if not exists (select 1 from partner_firmen where id = p_firma) then raise exception 'partner_unbekannt'; end if;

  insert into partner_konten as k (user_id, firma_id, geprueft, quelle)
  values (p_user, p_firma, true, 'admin')
  on conflict (user_id) do update set firma_id = excluded.firma_id, geprueft = true, quelle = 'admin';

  v_dom := lower(substring(coalesce(v_email, '') from '@([^@\s]+)$'));
  if p_domain_merken and v_dom is not null and not explore_freemail(v_dom) then
    update partner_firmen set domains = array_append(domains, v_dom)
     where id = p_firma and not (v_dom = any (domains));
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.admin_partner_zuordnen(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_partner_zuordnen(uuid, uuid, boolean) to authenticated;

-- Admin: Stufe eines Partners von Hand festlegen (null = aus dem
-- Vertriebscockpit, 'keine' = keine Gutscheine)
create or replace function public.admin_partner_stufe(p_firma uuid, p_stufe text)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.ist_nest_admin() then raise exception 'kein_admin'; end if;
  if p_stufe is not null and p_stufe not in ('klein', 'mittel', 'gross', 'keine') then
    raise exception 'stufe_ungueltig';
  end if;
  update partner_firmen set stufe = p_stufe where id = p_firma;
  if not found then raise exception 'partner_unbekannt'; end if;
  return jsonb_build_object('ok', true, 'stufe', explore_partner_stufe(p_firma),
                            'kontingent', explore_partner_kontingent(p_firma));
end $$;
revoke execute on function public.admin_partner_stufe(uuid, text) from public, anon;
grant execute on function public.admin_partner_stufe(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Rückbau (nur bei Bedarf, von Hand):
--   Erst explore-jahresgutscheine.sql und explore-termin-alarm.sql erneut
--   einspielen (stellt die Funktionen „ein Code pro Login" wieder her),
--   dann:
--   drop index if exists public.messe_gutscheine_firma_jahr_nr_key;
--   alter table public.messe_gutscheine drop constraint if exists messe_gutscheine_nummer_check;
--   alter table public.messe_gutscheine drop column if exists partner_firma, drop column if exists nummer;
--   drop trigger if exists vertrieb_partner_firma_anlegen on public.vertrieb_partner;
--   drop function if exists public.vertrieb_partner_firma_anlegen(), public.partner_firmen_vorschlaege(),
--     public.mein_partner_waehlen(uuid), public.admin_partner_zuordnen(uuid, uuid, boolean),
--     public.admin_partner_stufe(uuid, text), public.partner_konto_verknuepfen(uuid, uuid, text),
--     public.explore_konto_gutscheinstand(uuid, int), public.explore_jahresgutscheine_ausstellen(uuid, int),
--     public.explore_firma_email_passt(uuid, text), public.explore_konto_firma(uuid),
--     public.explore_partner_kontingent(uuid), public.explore_partner_stufe(uuid),
--     public.explore_kontingent_fuer_stufe(text), public.partner_stufe(numeric);
--   drop table if exists public.partner_konten, public.partner_firmen;
-- ---------------------------------------------------------------------
