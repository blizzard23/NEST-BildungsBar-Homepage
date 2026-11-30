-- =========================================================
-- Vertriebscockpit (/vertriebscockpit)
--
-- Die Firmenliste kommt aus dem Bewerbungstool (Tabelle bewerb_state:
-- Schlüssel "companies_base" = Basisdatensatz, "companies" = Änderungen und
-- selbst angelegte Firmen). Das Cockpit liest sie nur und schreibt dort nie.
-- Hier liegen ausschließlich die Vertriebsdaten je Unternehmen, verknüpft
-- über den Firmennamen wie im Bewerbungstool.
--
-- Zugriff nur über die Service-Role aus den passwortgeschützten Routen
-- /api/vertrieb/*. anon und authenticated haben keine Rechte.
-- Partnerdaten, Beiträge und Ziele gehören NICHT in dieses (öffentliche)
-- Repository, sondern nur in die Datenbank.
-- =========================================================

create table if not exists public.vertrieb_partner (
  firma              text primary key check (length(btrim(firma)) between 1 and 200),
  beitrag            numeric(10,2) check (beitrag >= 0),
  status             text check (status in ('aktiv', 'still')),
  gespraech          text check (gespraech in ('offen', 'eingeladen', 'gebucht', 'geführt')),
  ws26               integer check (ws26 between 0 and 999),
  ws27               integer check (ws27 between 0 and 999),
  paket              text check (paket in ('kein Paket', 'Jahrgangspaket', 'Ausbildungspaket')),
  gutschein          text check (gutschein in ('offen', 'eingelöst')),
  zusatz             integer check (zusatz between 0 and 999),
  stadt              text check (stadt in ('Wuppertal', 'Solingen', 'Remscheid', 'Essen', 'Andere')),
  naechster_schritt  text check (length(naechster_schritt) <= 500),
  branche            text check (length(branche) <= 200),
  ansprech           text check (length(ansprech) <= 300),
  budget             text check (length(budget) <= 500),
  notiz              text check (length(notiz) <= 5000),
  erstellt_am        timestamptz not null default now(),
  geaendert_am       timestamptz not null default now()
);

-- Ziele und Preise (z. B. Schlüssel "ziele")
create table if not exists public.vertrieb_einstellungen (
  schluessel    text primary key,
  wert          jsonb not null default '{}'::jsonb,
  geaendert_am  timestamptz not null default now()
);

create or replace function public.vertrieb_geaendert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.geaendert_am := now();
  return new;
end;
$$;

drop trigger if exists vertrieb_partner_geaendert on public.vertrieb_partner;
create trigger vertrieb_partner_geaendert
  before update on public.vertrieb_partner
  for each row execute function public.vertrieb_geaendert();

drop trigger if exists vertrieb_einstellungen_geaendert on public.vertrieb_einstellungen;
create trigger vertrieb_einstellungen_geaendert
  before update on public.vertrieb_einstellungen
  for each row execute function public.vertrieb_geaendert();

alter table public.vertrieb_partner enable row level security;
alter table public.vertrieb_einstellungen enable row level security;
revoke all on public.vertrieb_partner from anon, authenticated;
revoke all on public.vertrieb_einstellungen from anon, authenticated;
revoke all on function public.vertrieb_geaendert() from public, anon, authenticated;
