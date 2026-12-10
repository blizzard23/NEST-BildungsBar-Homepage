// Jahresplanungsgespräch 2027: Partnerunternehmen tragen einen Wunschtermin ein
// und prüfen ihn (components/JahresgespraechBuchung.jsx). Eine Belegung wird
// nirgends gezeigt; die API gleicht nur diesen Wunsch mit dem Microsoft-Kalender ab
// und schlägt, wenn er nicht passt, bis zu drei freie Alternativen vor.
// Gestaltung nach dem Redesign (public/assets/bb.css) plus jahresgespraech.css.
// Vorlagen (Mobbin): Calendly / Zoom Scheduler / Shade (Buchungskarte mit
// Termindetails links, Kalender rechts), Kooperation-Hero (Phone mit schwebenden Hinweisen).
import IC from "./icons";
import { JG } from "@/lib/jahresgespraech";

const MIN = JG.dauerMin;

export const heroHtml = `

  <!-- HERO (wie die anderen Seiten: Text links, Phone-Mockup rechts) -->
  <section class="hero jg-hero">
    <div class="container"><div class="hero-inner">
      <div class="hero-text">
        <span class="hero-badge">Für NEST-Partner</span>
        <h1>Dein Jahresplanungs&shy;gespräch<br /><em>2027</em></h1>
        <p class="lead">Lass uns gemeinsam dein Ausbildungsjahr 2027 planen! In ${MIN} Minuten schauen wir, was bei dir ansteht und wo wir dich am besten unterstützen können.</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#kalender">Wunschtermin prüfen →</a>
          <a class="btn btn-ghost" href="#themen">Was wir besprechen</a>
        </div>
      </div>
      <div class="hero-visual hero-visual--phone jg-hero-visual">
        <a class="hero-phone" href="#kalender" aria-label="Zum Kalender: Jahresplanungsgespräch 2027 buchen">
          <span class="hp-notch"></span>
          <div class="hp-screen jg-hp">
            <span class="hp-badge">Jahresgespräch</span>
            <div class="hp-title">Plane dein Jahr 2027</div>
            <div class="jg-hp-service">
              <span class="jg-hp-service-ic">${IC.calendar}</span>
              <span><b>Jahresplanungsgespräch</b><small>${MIN} Min · bei dir vor Ort</small></span>
            </div>
            <div class="jg-hp-feld">
              <small>Dein Wunschtermin</small>
              <span><i class="jg-hp-feld-ic">${IC.calendar}</i>Di, 12.01.2027<i class="jg-hp-feld-tr"></i>10:30 Uhr</span>
            </div>
            <div class="jg-hp-pruefen">Prüfen</div>
            <div class="jg-hp-frei"><span class="jg-hp-frei-ic">${IC.check}</span><span><b>Termin ist frei!</b><small>Jetzt Daten eintragen</small></span></div>
            <div class="jg-hp-zeile"></div>
            <div class="jg-hp-zeile jg-hp-zeile--kurz"></div>
            <div class="jg-hp-btn">Termin buchen</div>
          </div>
        </a>
        <div class="jg-float jg-float--top" aria-hidden="true"><span class="jg-float-ic">${IC.calendar}</span><span><b>Termin gebucht</b><small>Di · 12.01. · 10:30 Uhr</small></span></div>
        <div class="jg-float jg-float--bottom" aria-hidden="true"><span class="jg-float-ic jg-float-ic--navy">${IC.check}</span><span><b>Dein Jahr 2027</b><small>Explore und Workshops geplant</small></span></div>
      </div>
    </div></div>
  </section>

  <!-- THEMEN · Spalten mit Trennlinien (Linear) -->
  <section class="bb-sec bb-sec--tight jg-themen" id="themen">
    <div class="container">
      <div class="bb-head bb-head--split">
        <div>
          <span class="bb-kicker">${MIN} Minuten für dein Ausbildungsjahr</span>
          <h2 class="bb-h2">Das schauen wir uns <span class="bb-hl">gemeinsam an</span></h2>
        </div>
        <p class="bb-lead">Wir planen mit dir, wo wir dich 2027 am besten unterstützen können. Du gehst mit einem klaren Plan aus dem Gespräch.</p>
      </div>
      <div class="bb-cols">
        <div class="bb-col"><span class="bb-col__ic">${IC.target}</span><div class="bb-col__body"><h3>Was bei dir ansteht</h3><p>Wie sieht dein Ausbildungsjahr 2027 aus? Wir verschaffen uns gemeinsam einen Überblick.</p></div></div>
        <div class="bb-col"><span class="bb-col__ic">${IC.compass}</span><div class="bb-col__body"><h3>NEST Explore Termine</h3><p>Welche NEST Explore Termine passen zu dir? Wir suchen die passenden Schulen und Tage aus.</p><a class="bb-link" href="https://nest-explore.de" target="_blank" rel="noopener">nest-explore.de</a></div></div>
        <div class="bb-col"><span class="bb-col__ic">${IC.people}</span><div class="bb-col__body"><h3>Workshops</h3><p>Wann lohnen sich Workshops wie Azubi Knigge oder der Evaluationsworkshop? Wir planen sie passend ein.</p><a class="bb-link" href="https://nest-azubiconnect.de" target="_blank" rel="noopener">nest-azubiconnect.de</a></div></div>
      </div>
    </div>
  </section>

`;

// Linke Spalte der Buchungskarte (rechts sitzt das Wunschtermin-Feld)
export const detailsHtml = `
          <span class="jg-details-badge">${IC.clock} ${MIN} Minuten · bei dir vor Ort</span>
          <h2 class="jg-details-h">Dein Jahres&shy;planungs&shy;gespräch 2027</h2>
          <p class="jg-details-p">Lass uns gemeinsam dein Ausbildungsjahr 2027 planen! In ${MIN} Minuten schauen wir, was bei dir ansteht und wo wir dich am besten unterstützen können: Welche NEST Explore Termine passen zu dir? Wann lohnen sich Workshops wie Azubi Knigge oder der Evaluationsworkshop?</p>

          <ol class="jg-steps">
            <li><span class="jg-steps-n">1</span><div><b>Wunschtermin eintragen</b><span>Tag und Uhrzeit zwischen 9 und 16 Uhr.</span></div></li>
            <li><span class="jg-steps-n">2</span><div><b>Prüfen</b><span>Wir sagen dir sofort, ob der Termin frei ist, und schlagen dir sonst freie Alternativen vor.</span></div></li>
            <li><span class="jg-steps-n">3</span><div><b>Buchen</b><span>Daten eintragen, die Kalendereinladung kommt per E-Mail.</span></div></li>
          </ol>

          <div class="jg-help">
            <b>Lieber direkt absprechen?</b>
            <span>Schreib uns oder ruf an, wir finden einen Termin.</span>
            <a class="bb-link" href="mailto:info@nest-bildungsbar.de">info@nest-bildungsbar.de</a>
            <a class="bb-link" href="tel:017641933496">0176 419 334 96</a>
          </div>
`;
