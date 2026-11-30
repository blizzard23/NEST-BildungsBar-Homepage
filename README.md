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
`/jahresgespraech` (Wunschtermin für Partner prüfen und buchen, Abgleich mit dem Microsoft-Kalender)

**Dynamisch (Supabase):**
- `/partner-portal` – Login für Partnerunternehmen, eigene **Stellen** anlegen/löschen,
  **Veranstaltungen** sehen.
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

### Erinnerungen am Vortag (Cron)

`vercel.json` enthält einen **täglichen Cron** (`/api/cron/erinnerungen`, 16:00 UTC).
Er sucht alle Buchungen für **morgen** und schickt eine freundliche Erinnerung per
**E-Mail** (Resend bzw. SMTP) und – falls konfiguriert – per **WhatsApp**. Damit nichts doppelt
verschickt wird, wird je Buchung `erinnert_am` gesetzt.

- Pflicht dafür: `SUPABASE_SERVICE_ROLE_KEY` (Cron liest ohne Login) und `CRON_SECRET`.
- **WhatsApp** läuft über die **WhatsApp Cloud API (Meta)**. Du brauchst: ein WhatsApp-
  Business-Konto, eine Telefonnummern-ID, ein dauerhaftes Token und ein **genehmigtes
  Template** mit genau einer Variablen `{{1}}` (dort wird „Datum um Uhrzeit in Ort"
  eingesetzt), z. B. Template `terminerinnerung`:
  *„Hallo! Erinnerung: Dein Termin bei der NEST BildungsBar ist morgen, {{1}}. Wir freuen uns auf dich!"*
  Ohne diese WhatsApp-Variablen wird nur die E-Mail-Erinnerung verschickt.
- Cron testen: den Endpoint manuell aufrufen mit Header `Authorization: Bearer <CRON_SECRET>`.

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
- **Terminbuchungen:** ein fester Slot **17:00 Uhr** pro Beratungstag. Beratungstage je
  Standort: **Wuppertal & Essen Di/Do, Solingen Mo, Remscheid Mi** (jeweils 17–19 Uhr).
  Kapazität pro Tag: **Wuppertal 4 / Essen 2 / Solingen 2 / Remscheid 2**. Solingen und
  Remscheid sind bis **1. Oktober 2026** gesperrt (`buchbarAb` in `nest-app.js`,
  `BUCHBAR_AB` in `app/api/buchung/route.js`) – die Tage erscheinen im Kalender als
  „Ab Okt.". Vom **24.12.2026 bis 01.01.2027** sind alle Standorte gesperrt
  (Weihnachtspause, `GESPERRT_ALLE` in `nest-app.js` und `app/api/buchung/route.js`) –
  die Tage erscheinen im Kalender als „Gesperrt". Sind in **Wuppertal** alle Beratungstage
  der nächsten 7 Tage ausgebucht, zeigt der Kalender einen **Ausweich-Hinweis** mit dem
  jeweils nächsten freien Termin in **Solingen** und **Remscheid** (Suche 14 Tage im Voraus);
  ein Klick wechselt den Standort und wählt den Termin direkt aus (`AUSWEICH` in `nest-app.js`).
  Buchungen sind **verbindlich** – der Platz ist sofort vergeben
  (kein Bestätigen nötig), volle Tage werden als „ausgebucht" gesperrt, freie Tage zeigen die
  Restplätze. Beim Buchen wird in `buchungen` gespeichert, das NEST-Team benachrichtigt **und**
  die buchende Person bekommt sofort eine **Bestätigungsmail**. Am Vortag folgt eine
  **Erinnerung** (E-Mail + optional WhatsApp) über den Cron. Im **Admin-Bereich** siehst du
  pro Tag, **wer** gebucht hat (Name + Kontaktdaten) sowie die Auslastung. Beratungstage &
  Kapazität einstellbar in `nest-app.js` (`STANDORTE`), `app/api/buchung/route.js`,
  `app/api/verfuegbarkeit/route.js` und `app/partner-portal/page.jsx` (`KAPAZITAET`/`TERMIN_TAGE`).
- **Kontakt / Sonderanfrage:** werden per SMTP (`/api/kontakt`) gemailt, mit mailto-Fallback.
- **Erklärvideo Partnerschaft:** `public/assets/video/nest-partnerschaft-erklaervideo.mp4`
  (Vorschaubild daneben als `.jpg`). Läuft auf `/kooperation` unter den drei Stationen
  (`#erklaervideo`, Button im Hero springt hin und startet es) und im Partner-Login als
  Abschnitt „Erklärvideo" (Button in der Begrüßung). Kapitel (Startsekunde + Titel) und
  Pfade stehen in `lib/erklaervideo.js`, die Steuerung in `components/ErklaervideoSteuerung.jsx`.
  Neues Video: Datei unter gleichem Namen ersetzen (MP4/H.264, „faststart"), Kapitelzeiten anpassen.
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

## 7. Jahresgespräch: Wunschtermin mit Abgleich im Microsoft-Kalender

Auf `/jahresgespraech` gibt es **keinen Kalender mit Belegung**, sondern nur **ein Feld für den
Wunschtermin** (Datum + Uhrzeit) und einen Button **„Prüfen"**. Die Seite meldet nur, ob *dieser*
Termin frei ist oder nicht; niemand sieht, was sonst frei oder schon gebucht ist. Ist er frei,
erscheint das Formular zum Buchen.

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
3. **Nicht frei:** Partner probiert einen anderen Termin oder lässt sich per Klick einen
   Vorschlag von uns schicken (geht als Mail ans Team).
4. **Ohne Kalender-Anbindung** (oder wenn Microsoft nicht erreichbar ist) meldet die Prüfung
   „kann gerade nicht automatisch prüfen". Der Wunschtermin geht dann als Anfrage per Mail ans
   Team, der Partner bekommt eine Eingangsbestätigung.

Rate-Limits pro IP in 10 Minuten: 15 Prüfungen und 10 Buchungen (damit niemand den Kalender
abtastet).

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
