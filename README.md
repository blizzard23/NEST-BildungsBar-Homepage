# NEST BildungsBar – Website (Next.js + Supabase, für Vercel)

Komplette NEST-Website im Navy/Gold-Design – alle öffentlichen Seiten plus
**echtes Backend** über Supabase: Partner-Login, Stellenanzeigen, Blog und
Veranstaltungskalender. Deploy-fertig für **Vercel**.

---

## Was ist drin?

**Öffentliche Seiten** (statisch, schnell):
`/` Start · `/ueber-uns` · `/deine-zukunft` (Berufe-Browser mit Filter, Merkliste,
Live-Stellen) · `/beruf?b=<slug>` (Detailseiten für ~150 Berufe) · `/fuer-schulen` ·
`/kooperation` · `/referenzen` · `/kontakt` · `/terminbuchung` (Schüler-Buchung) · `/blog` ·
`/jahresgespraech` (Wunschtermin für Partner prüfen und buchen, Abgleich mit dem Microsoft-Kalender) ·
`/weihnachten` (Weihnachtsgruß an die Partner mit Video, nicht im Menü verlinkt)

**Dynamisch (Supabase):**
- `/partner-portal` – Login für Partnerunternehmen, eigene **Stellen** anlegen/löschen,
  **Veranstaltungen** sehen, **Explore-Jahresgutschein** abrufen.
- `/api/stellen` – liefert aktive Stellen (30 Tage) an die „Aktuelle Stellen"-Leiste.
- `/blog` + `/blog/<slug>` – Blogbeiträge aus Supabase.

Das Design/Verhalten (Berufe-Browser, Terminbuchung, FAQ, Reveal-Animationen)
steckt gebündelt in `public/assets/nest-app.js` + den CSS-Dateien in `public/assets/`.

---

## 1. Lokal starten (optional)

Voraussetzung: Node.js 18+.

```bash
npm install
cp .env.local.example .env.local   # Supabase-Werte eintragen (siehe Schritt 3)
npm run dev                         # http://localhost:3000
```

Ohne Supabase-Werte läuft die Seite trotzdem – nur Login/Blog/Stellen sind dann leer.

---

## 2. Auf GitHub laden

1. Diesen Ordner (`nest-vercel`) als **ZIP** entpacken bzw. als Projektordner nehmen.
2. Neues GitHub-Repo anlegen und hochladen – entweder per Weboberfläche
   („Add file → Upload files", den Ordnerinhalt hochziehen) oder per Git:

```bash
git init
git add .
git commit -m "NEST BildungsBar – Next.js + Supabase"
git branch -M main
git remote add origin https://github.com/DEIN-USER/nest-bildungsbar.git
git push -u origin main
```

> Wichtig: `node_modules` und `.next` werden durch `.gitignore` ausgeschlossen – das ist korrekt.

---

## 3. Supabase einrichten

1. Auf [supabase.com](https://supabase.com) ein Projekt anlegen.
2. **SQL Editor** öffnen → Inhalt von `supabase/schema.sql` einfügen → **Run**.
   (Legt Tabellen `stellen`, `veranstaltungen`, `posts`, `buchungen` + Sicherheitsregeln + Beispieldaten an.)
   - Danach `supabase/storage.sql` ausführen → legt den öffentlichen Bucket **`blog`**
     für Beitragsbilder an (Upload nur für den Admin).
   - *(Falls `schema.sql` schon vorher lief: zusätzlich `supabase/admin-policies.sql` und
     `supabase/buchungen.sql` ausführen, um Admin-Rechte und die Buchungstabelle nachzurüsten.)*
   - Danach `supabase/portal-fixes.sql` ausführen → Website-Feld für Ansprechpartner,
     Standard-Ansprechpartner in der DB (bearbeitbar) und sprechende Veranstaltungs-Links (Slugs).
   - `supabase/explore-jahresgutscheine.sql` → Jahresgutscheine für NEST Explore
     (im Projekt bereits als Migration `messe_jahresgutscheine` eingespielt, siehe Abschnitt 5).
   - `supabase/partner-kooperation.sql` → Partnerunternehmen, Zuordnung der Logins und 1 bis 3
     Jahresgutscheine je nach Kooperation (setzt `vertrieb.sql` und `explore-jahresgutscheine.sql`
     voraus; im Projekt als Migration `partner_kooperation` eingespielt). Welche Firmen Partner
     sind, steht nur in der Datenbank (`partner_firmen`), nicht im Repo.
   - Für den **Termin-Alarm** (NEST Explore, siehe Abschnitt 5) `supabase/explore-termin-alarm.sql`
     ausführen. Setzt die Tabellen von NEST Explore (`messe_termine`, `messe_gutscheine`, Migration
     `messe_jahresgutscheine`) und `partner-kooperation.sql` voraus. Im Projekt ist das bereits als Migration `explore_termin_alarm`
     eingespielt; das Skript ist wiederholbar und enthält am Ende die Befehle zum Zurückbauen.
   - Für **Erinnerung & Abmeldung bei Veranstaltungen** (siehe Abschnitt 5)
     `supabase/veranstaltung-erinnerung-abmeldung.sql` ausführen (nach
     `veranstaltung-anmeldungen.sql`; Migration `veranstaltung_erinnerung_abmeldung`). Wiederholbar,
     Befehle zum Zurückbauen stehen am Ende.
3. **Project Settings → API** → kopiere:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` Key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. **Admin- & Partner-Accounts:** Authentication → Users → **Add user** (E-Mail + Passwort).
   - **Admin:** `info@nest-bildungsbar.de` → sieht im Portal den **Admin-Bereich**
     (Veranstaltungen & Blogbeiträge anlegen/löschen, Bild-Upload).
   - **Partner:** beliebige E-Mail → kann eigene Stellen verwalten.

---

## 4. Bei Vercel deployen

1. Auf [vercel.com](https://vercel.com) → **Add New… → Project** → dein GitHub-Repo importieren.
2. Framework wird automatisch als **Next.js** erkannt (kein Build-Befehl nötig).
3. Unter **Environment Variables** eintragen:
   | Name | Wert |
   |------|------|
   | `NEXT_PUBLIC_SUPABASE_URL` | deine Supabase Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | dein anon public Key |
   | `RESEND_API_KEY` *(empfohlen)* | Resend API-Key (`re_…`) – hat Vorrang vor SMTP |
   | `SMTP_HOST` *(Fallback)* | `smtp.lima-city.de` |
   | `SMTP_PORT` *(Fallback)* | `465` |
   | `SMTP_SECURE` *(Fallback)* | `true` |
   | `SMTP_USER` *(Fallback)* | dein lima-city Postfach (E-Mail) |
   | `SMTP_PASS` *(Fallback)* | Postfach-Passwort |
   | `MAIL_TO` | `info@nest-bildungsbar.de` |
   | `MAIL_FROM` | Absenderadresse (bei Resend: verifizierte Domain) |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role-Secret (für den Erinnerungs-Cron) |
   | `CRON_SECRET` | langes Zufallsgeheimnis (schützt den Cron) |
   | `WHATSAPP_TOKEN` *(optional)* | WhatsApp Cloud API Token |
   | `WHATSAPP_PHONE_ID` *(optional)* | WhatsApp Telefonnummern-ID |
   | `WHATSAPP_TEMPLATE` *(optional)* | Name des genehmigten Templates |
   | `WHATSAPP_LANG` *(optional)* | Sprachcode, z. B. `de` |
   | `NEXT_PUBLIC_TERMIN_MAIL` *(optional)* | `info@nest-bildungsbar.de` |
   | `NEXT_PUBLIC_SITE_URL` *(empfohlen)* | `https://nest-bildungsbar.de` (Ziel der Passwort-Links) |
   | `MS_TENANT_ID` *(Jahresgespräch)* | Verzeichnis-ID (Mandant) aus Microsoft Entra |
   | `MS_CLIENT_ID` *(Jahresgespräch)* | Anwendungs-ID der App-Registrierung |
   | `MS_CLIENT_SECRET` *(Jahresgespräch)* | geheimer Clientschlüssel der App |
   | `MS_KALENDER_POSTFACH` *(Jahresgespräch)* | Postfach, dessen Kalender abgeglichen wird |
4. **Deploy** klicken. Fertig – Vercel gibt dir eine `…vercel.app`-URL.
   Eigene Domain unter **Settings → Domains** verbinden.

### Erinnerungen drei Tage vorher (Cron)

`vercel.json` enthält einen **täglichen Cron** (`/api/cron/erinnerungen`, 16:00 UTC).
Er sucht alle Buchungen der **nächsten drei Tage** (`ERINNERUNG_TAGE_VORHER` in
`lib/terminMail.js`), die noch nicht erinnert wurden, und schickt eine freundliche Erinnerung per
**E-Mail** (Resend bzw. SMTP) und – wenn die Person das bei der Buchung angehakt hat – zusätzlich
per **WhatsApp**. Damit nichts doppelt verschickt wird, wird je Buchung `erinnert_am` gesetzt.
Abgesagte Termine (`abgesagt_am`) werden nicht erinnert. Normal kommt die Erinnerung also genau
drei Tage vorher; wer kurzfristiger bucht, wird am Tag nach der Buchung erinnert (nicht am
Buchungstag selbst, da kam gerade die Bestätigung), wer erst für morgen bucht, gar nicht.
Bestätigung und Erinnerung an Gäste baut `lib/terminMail.js`: Text + HTML mit Adresse des
Standorts, Kontakt und Impressum, Antworten gehen per Reply-To an `MAIL_TO`; die Bestätigung
hat zusätzlich einen Kalenderanhang (`termin.ics`, eine Stunde). Die Standort-Adressen dort
müssen zu `content/terminbuchung.js` passen.
Im selben Lauf bekommen alle Unternehmen, die zu einer **Veranstaltung von morgen** angemeldet
(und nicht abgemeldet) sind, eine Erinnerungsmail mit **Abmelde-Button** (siehe Abschnitt 5).
Die beiden Teile laufen unabhängig: Scheitert einer, läuft der andere trotzdem.

- Pflicht dafür: `SUPABASE_SERVICE_ROLE_KEY` (Cron liest ohne Login) und `CRON_SECRET`.
- **WhatsApp** läuft über die **WhatsApp Cloud API (Meta)**. Du brauchst: ein WhatsApp-
  Business-Konto, eine Telefonnummern-ID, ein dauerhaftes Token und diese **genehmigte
  Vorlage** (Kategorie „Utility“, Sprache Deutsch, Name z. B. `terminerinnerung`):

  > Hey {{1}}, hier ist noch eine kurze Erinnerung an deinen Termin am {{2}} in der
  > NEST BildungsBar. Du findest uns hier: {{3}}
  >
  > Bring gern alles mit, was du schon vorbereitet hast – zum Beispiel deinen Lebenslauf,
  > Zeugnisse oder Praktikumsbescheinigungen. Dann können wir direkt loslegen.
  >
  > Du kannst doch nicht kommen? Dann sag den Termin bitte über den Button unten ab, damit
  > wir den Platz an jemand anderen vergeben können.
  >
  > Wir freuen uns auf dich!

  `{{1}}` = Vorname, `{{2}}` = Datum und Uhrzeit („Samstag, 19. Dezember um 17:00 Uhr“),
  `{{3}}` = Adresse des Standorts
  (`WHATSAPP_ADRESSEN` in `lib/whatsapp.js`, z. B. „coworkit, Grünewalder Str. 29-31, 42657 Solingen“). Dazu ein **Button „Termin absagen“** vom Typ
  „Website aufrufen“, **dynamisch**, URL `https://nest-bildungsbar.de/termin-absagen/{{1}}`
  (der Code setzt den Absage-Schlüssel der Buchung ein). Eine Vorlage **ohne** Button geht
  auch, dann in Vercel `WHATSAPP_ABSAGE_BUTTON=aus` setzen.
  Ohne die WhatsApp-Variablen wird nur die E-Mail-Erinnerung verschickt.
- **WhatsApp nur mit Einwilligung:** Im Buchungsformular (`/terminbuchung`) gibt es die Checkbox
  „Erinnere mich zusätzlich per WhatsApp“. Ist sie angehakt, wird die Telefonnummer Pflicht und
  die Buchung bekommt `whatsapp_erinnerung = true`. Nur an diese Buchungen schickt der Cron eine
  WhatsApp. Dafür muss die Spalte in Supabase existieren (`supabase/buchungen.sql` ausführen).
- Die Checkbox erscheint **erst, wenn `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` und
  `WHATSAPP_TEMPLATE` gesetzt sind** (Seite wird beim Build gerendert → nach dem Setzen der
  Variablen einmal neu deployen). Versandlogik: `lib/whatsapp.js`; Fehler stehen in den
  Vercel-Logs („WhatsApp-Erinnerung fehlgeschlagen …“).
- **Absagen per Link:** Jede Buchung hat einen geheimen Schlüssel (`absage_token`). Der Link
  `/termin-absagen/<token>` steht in Bestätigung und Erinnerung (Mail) und hinter dem Button
  der WhatsApp-Erinnerung. Die Seite zeigt den Termin, abgesagt wird erst per Klick (Link-
  Vorschauen und Mail-Scanner öffnen Links vorab). Danach: `abgesagt_am` gesetzt, Platz sofort
  wieder buchbar, keine Erinnerung mehr, Mail ans Team und Bestätigung an den Gast. Im
  Partner-Portal steht die Buchung durchgestrichen als „abgesagt“. Absagen geht bis
  einschließlich zum Termintag. Code: `lib/terminAbsage.js`, `app/api/termin-absage`,
  `components/TerminAbsagen.jsx`; Spalten in `supabase/buchungen.sql`.
- Cron testen: den Endpoint manuell aufrufen mit Header `Authorization: Bearer <CRON_SECRET>`.

### Warteliste für Beratungstermine

Wer keinen passenden Termin findet, setzt sich im Anfrageformular auf `/terminbuchung`
(Button **„Auf die Warteliste setzen“**) auf die Warteliste: Standorte auswählen, optional
WhatsApp anhaken. Der Gast bekommt eine Bestätigung mit Abmelde-Link, das Team eine Info-Mail.

- **Platz frei:** Sagt ein Gast über den Absage-Link ab oder löscht ihr eine Buchung im
  Partner-Portal, trägt ein Datenbank-Trigger den Termin in `warteliste_freie_plaetze` ein.
  Die **ältesten 10 Einträge** dieses Standorts bekommen sofort eine Mail (und, wenn gewünscht,
  eine WhatsApp) mit dem Button **„Jetzt Termin buchen“** → `/warteliste/termin/<id>`. Dort
  bucht ein Klick den Termin mit den Angaben von der Warteliste (Bestätigung + Kalenderanhang
  wie bei jeder Buchung). Wer zuerst klickt, bekommt den Platz; die anderen sehen
  „schon vergeben“ und bleiben auf der Liste. Je Person und Termin gibt es höchstens einen Hinweis.
  Nur Termine ab morgen; ist der Platz inzwischen wieder belegt, geht nichts raus.
- **Automatisch beendet:** Wer bucht (egal auf welchem Weg, Abgleich über die E-Mail), wird
  ausgetragen. Einträge gelten 60 Tage, beendete werden nach 180 Tagen gelöscht (Cron).
- **Übersicht:** Partner-Portal → Buchungen → „Warteliste“, je Standort, mit Austragen/Löschen.
- **WhatsApp für die Warteliste** braucht eine zweite **genehmigte Vorlage** (Kategorie
  „Utility“, Deutsch) und in Vercel `WHATSAPP_TEMPLATE_WARTELISTE` mit ihrem Namen, danach neu
  deployen (erst dann erscheint die Checkbox). Vorschlag, Name `warteliste_platz_frei`:

  > Hey {{1}}, gute Nachrichten: In der NEST BildungsBar {{3}} ist ein Platz frei geworden –
  > am {{2}}.
  >
  > Tipp auf den Button, um den Termin direkt zu buchen. Wer zuerst bucht, bekommt den Platz.
  >
  > Passt es dir nicht? Dann musst du nichts tun, du bleibst auf der Warteliste.

  `{{1}}` = Vorname, `{{2}}` = Datum und Uhrzeit, `{{3}}` = Standort („Wuppertal“). Button
  „Website aufrufen“ **„Termin buchen“**, dynamisch, URL
  `https://nest-bildungsbar.de/warteliste/termin/{{1}}`.
- Code: `lib/warteliste.js`, `lib/terminBuchen.js` (gemeinsam mit `/api/buchung`),
  `app/api/warteliste/*`, `components/WartelisteTermin.jsx`, `components/WartelisteAbmelden.jsx`;
  Tabellen und Trigger in `supabase/warteliste.sql`.

### Mailversand (Resend, sonst lima-city SMTP)

Aller Versand läuft über **`lib/mailer.js`** – Kontakt- und Sonderanfragen, Termin- und
Veranstaltungsbestätigungen, Erinnerungs-Cron, Passwort-Reset und die
Registrierungs-Bestätigung. Zwei Wege, **Resend hat Vorrang**:

**1. Resend (empfohlen)** – aktiv, sobald `RESEND_API_KEY` gesetzt ist.

- HTTPS-API (`api.resend.com`) statt SMTP. Auf Vercel der zuverlässigere Weg:
  Serverless-Funktionen und SMTP vertragen sich schlecht (Verbindungsaufbau bei jedem
  Aufruf, Timeouts, geblockte Ports), außerdem gibt es im Resend-Dashboard ein
  Zustellprotokoll – man sieht also, ob eine Mail rausging und was mit ihr passiert ist.
- **Voraussetzung:** Die Domain aus `MAIL_FROM` muss in Resend unter **Domains**
  verifiziert sein (DNS-Einträge für SPF/DKIM). Sonst antwortet die API mit **403** und
  es geht keine Mail raus. Ohne verifizierte Domain funktioniert nur
  `onboarding@resend.dev` und auch nur an die eigene Konto-Adresse – reicht zum Testen.
- Kein zusätzliches npm-Paket nötig, die Route spricht die REST-API direkt an.

**2. SMTP über lima-city** – der bisherige Weg, greift automatisch, solange kein
`RESEND_API_KEY` gesetzt ist. Damit bleibt der Versand auch ohne Resend funktionsfähig.

- **Server:** `smtp.lima-city.de` · **Port 465** (SSL, `SMTP_SECURE=true`) oder
  **Port 587** (STARTTLS, `SMTP_SECURE=false`).
- `SMTP_USER`/`SMTP_PASS` = Zugangsdaten deines lima-city-**Postfachs** (nicht der Login fürs Kundenkonto).
- `MAIL_FROM` muss zu diesem Postfach passen (sonst lehnt der Server den Versand ab).

Ist **keiner** von beiden Wegen konfiguriert, fallen die Formulare automatisch auf die
**mailto-Variante** zurück (öffnen das Mailprogramm) – nichts geht verloren.

### Passwort vergessen (Partner-Portal)

„Passwort vergessen?" läuft über die eigene Route **`/api/passwort-reset`** – bewusst
**nicht** über `supabase.auth.resetPasswordForEmail()`.

**Warum?** Supabase verschickt Auth-Mails über den SMTP-Server, der im Supabase-
Dashboard hinterlegt ist. Lehnt der die Anmeldung ab (z. B. weil das Postfach-Passwort
gewechselt wurde), antwortet `/auth/v1/recover` mit **HTTP 500 und leerem Body** – im
Portal stand dann nur „Fehler: {}", der Recovery-Token wurde zurückgerollt und es ging
**gar keine Mail** raus. Genau das war im August 2026 der Fall
(`535 "5.7.8 Error: authentication failed"` in den Supabase Auth-Logs).

Die eigene Route erzeugt den Link stattdessen über die **Admin-API**
(`auth.admin.generateLink`, verschickt selbst keine Mail) und mailt ihn über **denselben
Weg wie alle anderen Formulare** (`lib/mailer.js`: Resend, sonst SMTP). Damit hängt das
Zurücksetzen nicht mehr an der Supabase-SMTP-Konfiguration.

- Pflicht dafür: `SUPABASE_SERVICE_ROLE_KEY` und ein konfigurierter Mailversand
  (`RESEND_API_KEY` **oder** die `SMTP_*`-Variablen).
- `NEXT_PUBLIC_SITE_URL` bestimmt, wohin der Link führt (`…/partner-portal`). Ohne die
  Variable wird der Host der Anfrage genommen.
- Das Ziel muss in Supabase unter **Authentication → URL Configuration → Redirect URLs**
  erlaubt sein, sonst landet der Link auf der Site-URL.
- Die Antwort verrät nie, ob es zu einer Adresse einen Zugang gibt (keine Konto-Abfrage
  von außen); zusätzlich greift ein Rate-Limit von 5 Anfragen pro IP je 10 Minuten.

### Registrierung & Bestätigungsmail (Partner-Portal)

Die Registrierung läuft aus demselben Grund über die eigene Route
**`/api/registrierung`** – bewusst **nicht** über `supabase.auth.signUp()`.

**Warum?** Bei `signUp()` verschickt Supabase die Bestätigungsmail selbst, über denselben
Dashboard-SMTP. Lehnt der die Anmeldung ab, bricht der **komplette Signup** ab:
`/auth/v1/signup` antwortet mit **HTTP 500**, der eben angelegte Benutzer wird
zurückgerollt und es geht keine Mail raus. Für Unternehmen sah das so aus, als käme nur
die Bestätigungsmail nicht an – tatsächlich existierte der Zugang gar nicht, ein Login war
deshalb ebenfalls unmöglich (Supabase Auth-Log: `user_confirmation_requested` →
`535 "5.7.8 Error: authentication failed"`, September 2026).

Die eigene Route legt den Zugang über die **Admin-API** an, erzeugt den Bestätigungslink
mit `auth.admin.generateLink` (verschickt selbst keine Mail) und mailt ihn über
`lib/mailer.js`. Gleiche Voraussetzungen wie beim Passwort-Reset
(`SUPABASE_SERVICE_ROLE_KEY`, Mailversand konfiguriert, `NEXT_PUBLIC_SITE_URL` als
erlaubte Redirect-URL).

- Gibt es zu der Adresse **schon einen Zugang**, wird kein zweites Konto angelegt.
  Stattdessen geht eine Mail mit Link zum Passwortsetzen raus – der bestätigt beim Klick
  auch eine bisher unbestätigte Adresse. Die Antwort im Portal ist in beiden Fällen
  identisch, verrät also nicht, ob es das Konto schon gibt.
- Rate-Limit: 5 Anfragen pro IP je 10 Minuten.

> **Hinweis:** Der SMTP-Zugang unter **Authentication → Emails → SMTP Settings** im
> Supabase-Dashboard ist damit für Registrierung und Passwort-Reset nicht mehr nötig.
> Er sollte trotzdem korrigiert werden, falls später weitere Auth-Mails dazukommen
> (z. B. E-Mail-Adresse ändern, Einladungen).

Jeder weitere `git push` deployt automatisch neu.

---

## 5. Inhalte pflegen

- **Stellen:** Partner legen sie selbst im Portal an (oder du im Supabase-Table-Editor).
- **Blog:** Tabelle `posts` → Zeile anlegen, `published = true`. `inhalt` ist HTML.
- **Veranstaltungen & Blog:** im Partner-Portal → Admin-Bereich (Login als `info@nest-bildungsbar.de`).
- **Veranstaltungen: Erinnerung & Abmeldung.** Nach der Anmeldung (Seite `/veranstaltungen`,
  aus dem Portal über „Details & Anmeldung“) kommt die Bestätigung mit Kalenderdatei und
  Abmelde-Link, **am Vortag** (Cron, 16:00 UTC) eine Erinnerung mit Button „Von der Veranstaltung
  abmelden“. Der Link führt auf `/veranstaltungen/abmelden?t=<token>`: Die Seite zeigt die
  Anmeldung, abgemeldet wird erst per Klick (Mail-Scanner öffnen Links vorab). Im
  **Partner-Portal** zeigt die Veranstaltungskarte „Ihr seid angemeldet“ mit einem
  **Abmelden**-Button je Person. Dazu zählen Anmeldungen, die eingeloggt abgeschickt wurden (die
  Seite `/veranstaltungen` erkennt den Portal-Login, füllt Unternehmen und E-Mail vor und
  speichert `partner_id`), und solche mit der Adresse des Portal-Zugangs. Bei jeder Abmeldung
  bekommt das Team eine Mail und das Unternehmen eine Bestätigung. Im Admin-Bereich bleiben
  Abgemeldete durchgestrichen sichtbar, zählen aber nicht mehr mit (auch nicht im
  Namensschilder-Export und in der Anzeige „x Unternehmen angemeldet“). Abmelden geht bis
  einschließlich zum Veranstaltungstag. Mailtexte: `lib/veranstaltungMail.js`, Logik und Rechte:
  `supabase/veranstaltung-erinnerung-abmeldung.sql`, API: `app/api/veranstaltung-abmeldung`.
- **Terminbuchungen:** ein fester Slot **17:00 Uhr** pro Beratungstag. Beratungstage je
  Standort: **Wuppertal & Essen Di/Do, Solingen Mo, Remscheid Mi** (jeweils 17–19 Uhr).
  Kapazität pro Tag: **Wuppertal 4 / Essen 2 / Solingen 2 / Remscheid 2**. Solingen und
  Remscheid sind bis **1. Oktober 2026** gesperrt (`buchbarAb` in `nest-app.js`,
  `BUCHBAR_AB` in `app/api/buchung/route.js`) – die Tage erscheinen im Kalender als
  „Ab Okt.". Vom **24.12.2026 bis 01.01.2027** sind alle Standorte gesperrt
  (Weihnachtspause, `GESPERRT_ALLE` in `nest-app.js` und `app/api/buchung/route.js`) –
  die Tage erscheinen im Kalender als „Gesperrt". Einzelne Tage oder Zeiträume an nur
  einem Standort sperrst du über `gesperrt` in `STANDORTE` (`nest-app.js`) und `GESPERRT`
  in `app/api/buchung/route.js`. **Fest reservierte Plätze** (z. B. Gäste, die außerhalb der
  Website angemeldet sind) trägst du je Standort und Tag in `lib/terminReserviert.js` ein –
  sie zählen zu den Online-Buchungen dazu (Kalender, Kapazitätsprüfung, Admin-Auslastung).
  Aktuell in **Wuppertal**: 07.01.2027 → 3/4, 12.01. → 4/4, 19.01. → 3/4, 21.01. → 3/4,
  26.01. → 3/4. Sind in **Wuppertal** alle Beratungstage
  der nächsten 7 Tage ausgebucht, zeigt der Kalender einen **Ausweich-Hinweis** mit dem
  jeweils nächsten freien Termin in **Solingen** und **Remscheid** (Suche 14 Tage im Voraus);
  ein Klick wechselt den Standort und wählt den Termin direkt aus (`AUSWEICH` in `nest-app.js`).
  Buchungen sind **verbindlich** – der Platz ist sofort vergeben
  (kein Bestätigen nötig), volle Tage werden als „ausgebucht" gesperrt, freie Tage zeigen die
  Restplätze. Beim Buchen wird in `buchungen` gespeichert, das NEST-Team benachrichtigt **und**
  die buchende Person bekommt sofort eine **Bestätigungsmail**. Drei Tage vorher folgt eine
  **Erinnerung** (E-Mail + optional WhatsApp) über den Cron. Ist nichts frei, gibt es die
  **Warteliste** (siehe „Warteliste für Beratungstermine“). Im **Admin-Bereich** siehst du
  pro Tag, **wer** gebucht hat (Name + Kontaktdaten) sowie die Auslastung. Beratungstage &
  Kapazität einstellbar in `nest-app.js` (`STANDORTE`), `lib/terminRegeln.js`,
  und `app/partner-portal/page.jsx` (`KAPAZITAET`/`TERMIN_TAGE`).
- **NEST-Explore-Jahresgutscheine:** Jedes Partnerunternehmen bekommt pro Jahr je nach
  Kooperation Codes für kostenfreie Explore-Plätze: kleine Kooperation 1, mittlere 2, große 3
  (Stufe aus dem Beitrag im Vertriebscockpit, wie `stufe()` in `lib/vertriebOptionen.js`;
  Sonderbeiträge zählen wie klein). Die Codes gehören dem Unternehmen, alle zugeordneten Logins
  sehen dieselben (Karte unter „NEST Explore"). Sie gelten nur für Termine im Gutscheinjahr, sind
  bis 31.12. einlösbar (die Codes fürs Folgejahr gibt es ab 1. Dezember, Start ist 2027) und nicht
  übertragbar: Gebucht werden muss auf nest-explore.de mit einer Adresse des Unternehmens (bei
  Freemail nur genau mit der Login-Adresse). Bei der **Registrierung** schlägt das Feld
  „Unternehmen" ab dem ersten Buchstaben die NEST-Partner (Namen wie auf NESTplay) und die
  NESTplay-Unternehmen vor; wer einen Partner wählt, wird ihm zugeordnet. Passt die
  E-Mail-Domain nicht zum Partner, bestätigt der Admin die Zuordnung. Im **Admin-Bereich →
  „Explore-Gutscheine"** siehst du pro Jahr alle Codes je Partner, prüfst Zuordnungen, legst die
  Stufe bei Bedarf von Hand fest, sperrst Codes, gibst sie nach Stornos wieder frei, lädst die
  Liste als CSV und erinnerst alle Offenen. Logik und Regeln stehen in
  `supabase/explore-jahresgutscheine.sql` und `supabase/partner-kooperation.sql` (Komponenten:
  `app/partner-portal/ExploreGutschein.jsx`, `AdminExploreGutscheine.jsx`, `FirmenAuswahl.jsx`).
- **Dauergutscheine:** Codes mit `art = 'dauergutschein'` hängen an einer E-Mail-Domain (Spalte
  `domain`, z. B. für das NEST-Team): ohne Ablaufdatum, beliebig oft einlösbar, aber nur mit einer
  Adresse dieser Domain. Jeder Login der Domain sieht den Code als eigene Karte unter
  „NEST Explore“ (auch der Admin), mit der Zahl der bisherigen Buchungen. Angelegt werden sie
  nur in der Datenbank (Migration `explore_dauergutschein`), gesperrt im Admin-Portal von
  nest-explore.de unter „Gutscheine“.
- **NEST Explore & Termin-Alarm (Partner-Portal):** Der Abschnitt „NEST Explore an Schulen“
  listet die kommenden Termine aus `messe_termine` mit **Zielgruppe** (Schulform · Abschluss ·
  Jahrgang); der Button öffnet den Termin direkt im Terminkalender auf nest-explore.de. Darunter
  stellen Partner den **Termin-Alarm** ein (`app/partner-portal/TerminAlarm.jsx`, Anker
  `#termin-alarm`): Schulformen, Abschlüsse, Jahrgänge und Orte, die sie interessieren (nichts
  gewählt = egal; „Wuppertal“ umfasst auch „Wuppertal-Barmen“). Gespeichert wird in
  `explore_suchprofile` (ein Profil je Partner-Konto, RLS: nur das eigene). Mit dem Filter
  „Passend für euch“ sehen sie sofort, welche Termine schon passen. Sobald im Admin-Portal von
  NEST Explore ein passender Termin veröffentlicht wird, geht eine Mail an die Adresse des
  Partner-Zugangs – mit Gutscheincode (Jahresgutschein bzw. zugeordneter Code), falls noch einer
  offen ist. Versand, Gutschein-Logik und Abmeldung liegen im Repo **NEST-Messe-Homepage**
  (README dort: „Zielgruppe & Termin-Alarm für Partner“). Die Auswahllisten stehen in
  `lib/exploreKriterien.js` und müssen dieselben Schlüssel haben wie `lib/explore-kriterien.js`
  in NEST-Messe-Homepage und die Prüfung in `supabase/explore-termin-alarm.sql`
  (`explore_erlaubt`). Die Ort-Vorschläge (Standorte + Orte der Termine) kommen aus
  `STANDARD_ORTE`.
- **Kontakt / Sonderanfrage:** werden per SMTP (`/api/kontakt`) gemailt, mit mailto-Fallback.
- **Erklärvideo Partnerschaft:** `public/assets/video/nest-partnerschaft-erklaervideo.mp4`
  (Vorschaubild daneben als `.jpg`). Läuft auf `/kooperation` unter den drei Stationen
  (`#erklaervideo`, Button im Hero springt hin und startet es) und im Partner-Login als
  Abschnitt „Erklärvideo" (Button in der Begrüßung). Kapitel (Startsekunde + Titel) und
  Pfade stehen in `lib/erklaervideo.js`, die Steuerung in `components/ErklaervideoSteuerung.jsx`.
  Neues Video: Datei unter gleichem Namen ersetzen (MP4/H.264, „faststart"), Kapitelzeiten anpassen.
- **Weihnachtsgruß (`/weihnachten`):** Texte in `content/weihnachten.js`, Gestaltung in
  `public/assets/weihnachten.css`, Jahr und Video in `lib/weihnachten.js`. Im Hero unser
  Weihnachtsgeschenk, der Tee „Finnische Waldhütte“ (`public/assets/img/weihnachten/`, freigestellt
  als WebP). Das Video liegt als `public/assets/video/weihnachtsgruss-2026.mp4` im Repo, das
  Vorschaubild als `weihnachtsgruss-2026.jpg` daneben. Die Seite erkennt die Dateien beim Build;
  fehlen sie, zeigt sie einen Platzhalter (verpacktes Geschenk „Bald online"). Länge für den
  Play-Button in `lib/weihnachten.js` (`dauer`). Der Button „Weihnachtsgruß ansehen“ im Hero
  springt zum Video und startet es (Steuerung wie beim Erklärvideo).
  **Video ersetzen:** Original fürs Web neu rechnen (1080p, Datei bleibt so deutlich unter
  GitHubs Grenze von 100 MB, im Browser-Upload von GitHub sogar nur 25 MB):
  `ffmpeg -i original.mp4 -c:v libx264 -preset slow -crf 21 -profile:v high -level 4.1 -pix_fmt yuv420p -maxrate 6M -bufsize 12M -c:a aac -b:a 160k -movflags +faststart weihnachtsgruss-2026.mp4`.
  Vorschaubild: `ffmpeg -ss 6 -i original.mp4 -frames:v 1 -q:v 4 weihnachtsgruss-2026.jpg`.
  Alternativ eine öffentliche Adresse (z. B. Supabase Storage) bei `src` eintragen.
  Fürs nächste Jahr: `jahr`/`neuesJahr` und die Dateinamen in `lib/weihnachten.js` hochzählen.
- **Berufe / Texte / Bilder:** in `public/assets/` (`berufe-data` & Co. stecken im
  Bundle `nest-app.js`; Bilder unter `public/assets/img/berufe/`).

---

## 6. Azubi-Chat für Workshops (Leon & Lisa)

Digitale Workshop-Begleitung: Die Azubi-Personas **Leon** (17, Mechatroniker) und
**Lisa** (21, Industriekauffrau) aus den Profil-Handouts stehen als KI-Chat bereit.
Teilnehmende scannen den QR-Code auf dem jeweiligen Profil und landen direkt im Chat
mit dieser Persona. Sie können Fragen stellen, Situationen durchspielen oder eine
Stellenanzeige einfügen und bekommen eine ehrliche Reaktion aus Sicht der Persona.

- **Nur über den Link erreichbar:** `/azubi-chat/<zugangscode>?mit=leon` bzw. `?mit=lisa`.
  Die Seite ist nirgends verlinkt und auf `noindex` gesetzt; ein falscher Code ergibt 404,
  die API antwortet mit 403. Weil dieses Repository öffentlich ist, steht im Code nur der
  **SHA-256-Hash** des Zugangscodes (`lib/azubiChat.js`). Der Code selbst steht nur im
  QR-Code der Profil-PDFs.
- **Code ändern** (z. B. nach dem Workshop, damit alte Links nicht mehr gehen): neuen Code
  wählen (6–40 Zeichen, a–z und 0–9), Hash erzeugen und in `lib/azubiChat.js` eintragen,
  danach neue QR-Codes erstellen:
  ```bash
  node -e "console.log(require('crypto').createHash('sha256').update('NEUERCODE').digest('hex'))"
  ```
- **Vorgaben für den Chatbot:** Profil, Tonfall und Grenzen beider Personas stehen in
  `lib/azubiChat.js` (`systemPrompt`). Begrüßung, Vorschläge und Steckbrief auf der Seite
  ebenfalls dort.
- **Technik:** `app/azubi-chat/[zugang]/` (Seite), `app/api/azubi-chat/route.js`
  (Claude, Antwort wird gestreamt). Nutzt denselben `ANTHROPIC_API_KEY` wie der
  NEST-Assistent im Partner-Login, es ist also nichts zusätzlich einzurichten.
  Rate-Limit: 80 Nachrichten pro IP in 10 Minuten (großzügig, weil ein Workshop-Raum oft
  über dieselbe IP ins Netz geht). Chatverläufe werden nicht gespeichert, nur im
  Browser-Tab.

---

## 7. Vertriebscockpit (intern)

Arbeitswerkzeug fürs NEST-Team unter **`/vertriebscockpit`**: Umsatz gegen Ziel, fünf
Kennzahlen, Gesprächs-Pipeline (offen → eingeladen → gebucht → geführt), Gruppen A/B/C und
die Partnerliste mit Detail-Panel. Alles wird beim Verlassen eines Feldes gespeichert und ist
für das ganze Team sofort sichtbar. Export als CSV (öffnet in Excel).

- **Zugang:** Team-Passwort in der Vercel-Umgebungsvariable **`VERTRIEB_PASSWORT`**
  (mind. 8 Zeichen), danach neu deployen. Ohne die Variable bleibt die Seite gesperrt.
  Nach dem Login gilt ein signiertes Cookie 14 Tage. **Passwort ändern meldet alle ab.**
  Die Seite ist nirgends verlinkt, `noindex` und nicht einbettbar; ohne Login liefert weder
  die Seite noch `/api/vertrieb` Daten. 10 Login-Versuche pro IP in 10 Minuten.
  Braucht außerdem `SUPABASE_SERVICE_ROLE_KEY` (ist für Cron/Passwort-Reset ohnehin gesetzt).
- **Firmenliste kommt aus dem Bewerbungstool:** Das Cockpit liest die Tabelle
  `bewerb_state` (Schlüssel `companies_base` = Basisdatensatz, `companies` = Änderungen,
  selbst angelegte Firmen und Löschliste `deleted`) mit derselben Logik wie das
  Bewerbungstool und schreibt dort nie. Umbenennungen zeigt es mit dem neuen Namen an,
  die Vertriebsdaten hängen weiter am ursprünglichen Namen (wie `_key` im Bewerbungstool).
  **Neue Unternehmen im Bewerbungstool erscheinen automatisch** (Abgleich jede Minute und beim
  Zurückkehren in den Tab). Kontaktperson, E-Mail und Ort zeigt das Panel aus dem
  Bewerbungstool an; den Standort leitet es aus dem Ort ab, solange keiner gesetzt ist.
- **Vertriebsdaten:** Tabelle `vertrieb_partner` (ein Eintrag je Firmenname), Ziele und Preise
  in `vertrieb_einstellungen` (Schlüssel `ziele`, im Cockpit über „Ziele" änderbar).
  Einrichtung: `supabase/vertrieb.sql`. Zugriff nur über die Service-Role, `anon` und
  `authenticated` haben keine Rechte.
- **Nur was live im Bewerbungstool steht:** Liste, Kennzahlen und Export enthalten
  ausschließlich Unternehmen, die aktuell im Bewerbungstool stehen. Wird dort ein Unternehmen
  entfernt, verschwindet es auch hier. Seine Vertriebsdaten bleiben in `vertrieb_partner`
  liegen (unsichtbar, nicht mitgezählt) und sind automatisch wieder da, wenn das Unternehmen
  unter genau diesem Namen erneut angelegt wird. „Zuordnung korrigieren" im Panel überträgt
  Vertriebsdaten von einem Unternehmen auf ein anderes.
- **Wichtig, weil dieses Repository öffentlich ist:** Partnernamen, Beiträge und Zielwerte
  stehen ausschließlich in Supabase, nicht im Code.
- **Basisdatensatz:** Das Bewerbungstool (Branch `main`, `api/companies.js`) schreibt seinen
  Basisdatensatz selbst nach `companies_base` (Felder `name`, `kontakt`, `email`, `ort`),
  sobald er sich im Code ändert und jemand das Bewerbungstool öffnet.
- **Technik:** `app/vertriebscockpit/` (Seite, Login, Oberfläche), `app/api/vertrieb/`
  (Daten, Login/Logout, Verknüpfen, Ziele), `lib/vertrieb.js` (Zugang, Abgleich, Prüfung),
  `lib/vertriebOptionen.js` (Auswahlwerte, Gruppen- und Preisstufen-Regeln),
  `public/assets/vertrieb.css`.

---

## 8. Ausbildungscheck 2027 (intern, Prototyp)

Interview-Leitfaden fürs Tablet unter **`/ausbildungscheck`** für die Jahresplanungsgespräche.
Gleicher Zugang wie das Vertriebscockpit (Team-Passwort `VERTRIEB_PASSWORT`, ein Login gilt für
beide Seiten), gleiche Partnerliste aus dem Bewerbungstool. Im Cockpit oben verlinkt.

- **Ablauf:** Partner auswählen → 8 Schritte (ca. 45 Min): Rückblick 2026 · Recruiting 2027/28 ·
  Start des neuen Jahrgangs · Azubis im Alltag · Ausbildende · Rahmen (Entscheider, Budget,
  Zeitfenster) · Offene Termine · Top 3 des Partners. Jede Frage hat eine Skala 1–5
  (1 = großer Handlungsbedarf, 5 = läuft sehr gut) und ein Notizfeld. Alles wird automatisch
  gespeichert und zusätzlich im Browser zwischengespeichert (WLAN-Ausfall beim Partner).
- **Rückblick: Stand der Partnerschaft** (`lib/ausbildungscheckPartner.js`, automatisch beim
  Öffnen): NESTplay-Spiele des Unternehmens (online / Entwurf, gespielte Runden und Mitspielende,
  Link zum Spiel), ob es ein Kundenkonto auf NESTplay hat und ob es im Partner-Portal registriert
  ist (Logins mit letzter Anmeldung, Registrierungen ohne Zuordnung). Daraus entstehen
  Gesprächsimpulse. Zuordnung über `partner_firmen` (Cockpit-Firma, `nestplay_ref`), sonst über
  den Firmennamen. Nutzt `NEXT_PUBLIC_NESTPLAY_SUPABASE_URL` / `…_ANON_KEY` wie das Partner-Portal.
  Der Stand wird mit dem Gespräch gespeichert und steht in Zusammenfassung und HubSpot-Notiz.
- **Ergebnis:** Ausbildungsprofil + höchstens drei Empfehlungen mit Preis, bei zwei oder mehr
  Workshops im Betrieb als Paket mit Rabatt. „PDF" druckt genau dieses Blatt (Druckdialog →
  „Als PDF sichern"). Budget, Entscheider und Export stehen nur in der „Nachbereitung".
- **Regeln** (`lib/ausbildungscheck.js`): Jedes Thema führt zu genau einem Baustein (z. B.
  Kommunikation → Workshop Kommunikation). Empfohlen wird in dieser Reihenfolge: die Top 3 des
  Partners, dann von euch ergänzte Themen, dann alles mit Skala im Schnitt 2 oder schlechter.
  Abbrüche und unbesetzte Plätze erhöhen den Bedarf bei „Azubis halten" bzw. „Recruiting".
- **Offene Termine (Einzelplätze):** 1. Azubi 100 €, 2. Azubi 75 €, ab dem 3. Azubi je 50 €
  (je offenem Termin). Bis zu 4 Teilnehmenden (einstellbar) empfiehlt der Check den offenen
  Termin statt eines Workshops im Betrieb. Die Auswertung zeigt die Nachfrage je Thema und Monat.
- **Preise & Regeln** im Tab „Preise & Regeln", gespeichert in `vertrieb_einstellungen`
  (Schlüssel `ausbildungscheck`). Leere Workshop-Preise nutzen den „Preis je Workshop" aus den
  Zielen im Cockpit, NEST Explore den „Preis je Zusatzplatz". Keine Preise im Code.
- **Auswertung** über alle Partner: häufigste Themen (Punkte aus den Top 3), Vorschlag für
  Ausbildungsdialog, Netzwerktreffen und Podcast, Nachfrage nach offenen Terminen, Budgets,
  Export als CSV.
- **Abschließen** setzt das Gespräch im Vertriebscockpit auf „geführt".
- **Lexoffice** (optional): `LEXOFFICE_API_KEY` in Vercel setzen (Lexoffice → Einstellungen →
  Öffentliche API). „Angebotsentwurf anlegen" erstellt einen **Entwurf** (nicht versendet),
  beim vorhandenen Kunden mit genau diesem Firmennamen, sonst mit einmaliger Adresse.
  `LEXOFFICE_API_URL` (Standard `https://api.lexware.io`) und `LEXOFFICE_APP_URL` nur ändern,
  falls Lexware die Adressen ändert.
- **HubSpot** (optional): `HUBSPOT_TOKEN` einer Private App (Unternehmen lesen, Notizen
  schreiben). „In HubSpot eintragen" legt die Zusammenfassung als Notiz am Unternehmen an;
  bei mehreren Treffern fragt die App nach.
- **Einrichtung:** `supabase/ausbildungscheck.sql` im SQL-Editor ausführen (nach `vertrieb.sql`).
- **Technik:** `app/ausbildungscheck/` (Seite, Interview, Ergebnis, Auswertung, Einstellungen),
  `app/api/ausbildungscheck/` (Daten, Einstellungen, Partner-Stand, Lexoffice, HubSpot), `lib/ausbildungscheck.js`
  (Leitfaden, Regeln, Preise – von Seite und Server gemeinsam genutzt),
  `lib/ausbildungscheckServer.js`, `public/assets/ausbildungscheck.css`.

---

## 9. Jahresgespräch: Wunschtermin mit Abgleich im Microsoft-Kalender

Auf `/jahresgespraech` gibt es **keinen Kalender mit Belegung**, sondern nur **ein Feld für den
Wunschtermin** (Datum + Uhrzeit) und einen Button **„Prüfen"**. Die Seite meldet, ob *dieser*
Termin frei ist. Ist er frei, erscheint das Formular zum Buchen. Ist er nicht frei, schlägt sie
**bis zu drei freie Alternativen** vor; mehr über die Belegung sieht niemand.

**Regeln** (alle in `lib/jahresgespraech.js`, `JG`):

- Gespräch **60 Minuten**, Beginn zwischen **9:00 und 15:00 Uhr** im 30-Minuten-Takt
  (spätestes Ende 16:00 Uhr).
- **60 Minuten Fahrzeit davor und danach** (An- und Abreise) müssen im Kalender frei sein.
  Ein Gespräch um 10:00 braucht also 9:00–12:00 frei.
- Mo–Fr, ohne gesetzliche Feiertage in NRW, frühestens **übermorgen**, höchstens
  **ca. 6 Monate** im Voraus.

**Ablauf** (`app/api/jahresgespraech/route.js`):

1. **Prüfen** (`aktion: "pruefen"`): Die API liest über **Microsoft Graph** die Termine im
   Zeitraum Anfahrt bis Rückfahrt (`lib/msKalender.js`) und antwortet nur mit `frei`, `belegt`
   oder `unbekannt`. Dabei wird nichts eingetragen. Als belegt zählt alles außer „Frei" und
   abgesagten Terminen, also auch „Mit Vorbehalt", „Abwesend" und ganztägige Termine.
2. **Frei → Buchen:** Partner trägt seine Daten ein. Die API prüft noch einmal (es könnte
   inzwischen jemand anderes gebucht haben), trägt das Gespräch ein (Kategorie
   „Jahresgespräch") und der Partner bekommt automatisch eine **Outlook-Einladung**. Davor und
   danach wird je ein Block „Anfahrt"/„Rückfahrt" (Kategorie „Fahrzeit") eingetragen. Das Team
   bekommt eine Info-Mail. Fahrzeit-Blöcke zweier Gespräche dürfen sich überlappen, zwischen
   zwei Gesprächen reicht also eine Stunde.
3. **Nicht frei:** Die API holt einmal die Belegung von der Wunschwoche bis zwei Wochen danach
   und schlägt bis zu **drei freie Termine** vor (`alternativen()` in `lib/jahresgespraech.js`,
   Einstellungen in `VORSCHLAG`): zuerst **derselbe Tag** (höchstens zwei Uhrzeiten, die am
   nächsten an der Wunschzeit liegen), dann **andere Tage derselben Woche** (Nachbartage zuerst),
   dann die **Folgewochen**, je Tag einer und möglichst zur Wunschzeit. Ein Klick übernimmt den
   Vorschlag direkt zum Buchen (beim Buchen wird noch einmal geprüft). Passt nichts, probiert der
   Partner einen anderen Termin oder lässt sich per Klick einen Vorschlag von uns schicken (geht
   als Mail ans Team).
4. **Ohne Kalender-Anbindung** (oder wenn Microsoft nicht erreichbar ist) meldet die Prüfung
   „kann gerade nicht automatisch prüfen". Der Wunschtermin geht dann als Anfrage per Mail ans
   Team, der Partner bekommt eine Eingangsbestätigung.

Rate-Limits pro IP in 10 Minuten: 15 Prüfungen und 10 Buchungen (damit niemand den Kalender
abtastet).

### Unternehmen auswählen und Übersicht im Ausbildungscheck

- **Dropdown:** Das Feld „Unternehmen" schlägt wie die Registrierung im Partner-Portal ab dem
  ersten Buchstaben Partner vor (`app/partner-portal/FirmenAuswahl.jsx`). Die Liste kommt von
  `GET /api/jahresgespraech` und enthält dieselben Unternehmen wie Ausbildungscheck und
  Vertriebscockpit (Bewerbungstool), gefunden auch unter der Kurzform und dem Namen aus der
  Registrierung. Nach außen gehen nur Name, Firmenanschrift und eine Kennung. Freitext bleibt
  möglich.
- **Anschrift vorausgefüllt:** Wählt der Partner sein Unternehmen, steht die im Bewerbungstool
  hinterlegte Anschrift (Straße, PLZ, Ort) schon im Feld „Wo findet das Gespräch statt?" und
  lässt sich ändern. Selbst Eingetipptes wird nie überschrieben; wechselt das Unternehmen,
  wechselt die automatisch eingetragene Anschrift mit.
- **Zuordnung:** Gewählter Partner oder ein eindeutig passender Name ordnet die Buchung zu
  (`lib/jahresgespraechServer.js`). Jede Buchung und Anfrage wird in
  `jahresgespraech_buchungen` gespeichert. Eine Buchung setzt im Vertriebscockpit die Stufe
  „gebucht" (außer das Gespräch ist dort schon „geführt").
- **Ausbildungscheck:** In der Gesprächsliste steht bei jedem Partner sein Termin, der Filter
  „Termin gebucht" zeigt nur diese. Im Reiter **„Termine"** stehen alle Buchungen mit Kontakt,
  Ort und Nachricht. Dort lassen sich Buchungen ohne Zuordnung einem Partner zuordnen,
  Anfragen als gebucht markieren und Termine entfernen (der Outlook-Eintrag bleibt, bitte dort
  absagen). Wer den Check für einen Partner mit Termin startet, bekommt Datum und
  Ansprechperson aus der Buchung vorausgefüllt.
- **Einrichtung:** `supabase/jahresgespraech.sql` einmal im SQL-Editor ausführen (nach
  `vertrieb.sql`). Ohne die Tabelle funktioniert die Buchung weiter, nur die Übersicht bleibt leer.

### Kalender anbinden (einmalig, braucht Admin-Rechte im Microsoft 365)

1. **App registrieren:** [entra.microsoft.com](https://entra.microsoft.com) → *Identität →
   Anwendungen → App-Registrierungen → Neue Registrierung*, Name z. B. „NEST Website Kalender",
   nur dieses Verzeichnis. Von der Übersicht kopieren: **Anwendungs-ID** (`MS_CLIENT_ID`) und
   **Verzeichnis-ID** (`MS_TENANT_ID`).
2. **Berechtigung:** *API-Berechtigungen → Berechtigung hinzufügen → Microsoft Graph →
   Anwendungsberechtigungen →* **`Calendars.ReadWrite`** → danach
   **„Administratorzustimmung erteilen"**.
3. **Geheimnis:** *Zertifikate & Geheimnisse → Neuer geheimer Clientschlüssel* → den **Wert**
   sofort kopieren (`MS_CLIENT_SECRET`). Ablaufdatum notieren, vorher erneuern.
4. **Auf ein Postfach beschränken (dringend empfohlen):** Ohne Beschränkung darf die App
   *alle* Kalender im Mandanten lesen und schreiben. In der Exchange-Online-PowerShell:
   ```powershell
   Connect-ExchangeOnline
   New-ApplicationAccessPolicy -AppId <MS_CLIENT_ID> -PolicyScopeGroupId <postfach@nest-bildungsbar.de> `
     -AccessRight RestrictAccess -Description "Website: nur Kalender Jahresgespräch"
   Test-ApplicationAccessPolicy -Identity <postfach@nest-bildungsbar.de> -AppId <MS_CLIENT_ID>   # -> Granted
   ```
   (Alternativ über „RBAC for Applications" in Exchange Online. Die Änderung kann bis zu
   einer Stunde brauchen, bis sie greift.)
5. **In Vercel** die vier Variablen `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`,
   `MS_KALENDER_POSTFACH` setzen und neu deployen.

**Testen:** Auf der Seite einen Wunschtermin wählen, der im Kalender sicher frei ist, und einen,
der belegt ist. Fehler stehen in den Vercel-Logs unter „Jahresgespräch: …".

---

## Projektstruktur

```
nest-vercel/
├── app/                  # Next.js App Router (Seiten + API)
│   ├── layout.jsx        # Header/Footer, CSS, Config, Bundle-Script
│   ├── page.jsx          # Startseite
│   ├── <route>/page.jsx  # öffentliche Seiten (rendern content/<name>.js)
│   ├── beruf/page.jsx    # Beruf-Detail (clientseitig befüllt)
│   ├── blog/             # Blog-Liste + [slug]
│   ├── jahresgespraech/  # Wunschtermin für Partner (Kalender: components/JahresgespraechBuchung.jsx)
│   ├── partner-portal/   # Login + Stellenverwaltung (Supabase)
│   └── api/stellen/      # öffentliche Stellen-API
├── components/           # Header, Footer
├── content/              # Seiteninhalte als JS-Module (aus dem Theme erzeugt)
├── lib/                  # Supabase-Clients
├── public/assets/        # CSS, gebündeltes JS, Bilder (~70 MB)
├── supabase/schema.sql   # Datenbank-Setup
└── package.json
```
