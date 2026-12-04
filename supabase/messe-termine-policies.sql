-- =====================================================================
-- NEST Explore – Termine: nur der Admin darf sie anlegen, ändern, löschen
--
-- Die Tabelle `messe_termine` wird zentral im NEST-Explore-Projekt
-- (nest-explore.de, Admin → Termine) gepflegt, liegt aber im selben
-- Supabase-Projekt wie das Partner-Portal.
--
-- Ausgangslage: Die Schreib-Policies hießen zwar „admin", galten aber für
-- JEDEN eingeloggten Account (`using (true)` / `with check (true)` für die
-- Rolle `authenticated`). Da sich Unternehmen im Partner-Portal selbst
-- registrieren können, hätte jede Partnerfirma per REST-API (anon-Key +
-- eigene Session) Termine anlegen, ändern (z. B. `belegt`, `plaetze`,
-- `datum`, Zielgruppe) oder löschen können.
--
-- Ab hier: Anlegen, Ändern und Löschen nur für info@nest-bildungsbar.de
-- (Hilfsfunktion `public.ist_nest_admin()`). Lesen bleibt für alle offen
-- (`messe_termine_public_read`, unverändert) – die Website und das Portal
-- zeigen die Termine weiterhin an.
--
-- Nicht betroffen:
--   - Buchungen erhöhen `belegt` über `buche_messe_platz` (security definer,
--     Eigentümer postgres) – RLS greift dort nicht.
--   - Das Messe-Admin-Dashboard (TermineManager, BuchungenManager) und der
--     Admin-Bereich im Partner-Portal schreiben mit der Admin-Session.
--
-- Idempotent: kann beliebig oft ausgeführt werden.
-- =====================================================================

drop policy if exists "messe_termine_admin_insert" on public.messe_termine;
create policy "messe_termine_admin_insert" on public.messe_termine
  for insert to authenticated
  with check ( public.ist_nest_admin() );

drop policy if exists "messe_termine_admin_update" on public.messe_termine;
create policy "messe_termine_admin_update" on public.messe_termine
  for update to authenticated
  using ( public.ist_nest_admin() )
  with check ( public.ist_nest_admin() );

drop policy if exists "messe_termine_admin_delete" on public.messe_termine;
create policy "messe_termine_admin_delete" on public.messe_termine
  for delete to authenticated
  using ( public.ist_nest_admin() );

-- Kontrolle:
--   select policyname, cmd, qual, with_check
--     from pg_policies where tablename = 'messe_termine';
--
-- ---------------------------------------------------------------------
-- Zurücknehmen (falls ein weiterer Account Termine pflegen soll): die
-- Prüfung erweitern, z. B.
--     using ( public.ist_nest_admin()
--             or (auth.jwt() ->> 'email') = 'weitere@adresse.de' )
-- ---------------------------------------------------------------------
