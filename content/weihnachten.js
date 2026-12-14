// Weihnachtsgruß an unsere Partner (/weihnachten).
// Aufbau wie die anderen Seiten (Hero mit Bild rechts, bb.css-Bausteine). Im Hero unser
// Weihnachtsgeschenk: Tee „Finnische Waldhütte“ (beim Netzwerktreffen verteilt, sonst beim
// Jahresgespräch). Dazu weihnachtliche Akzente in Navy und Gold: Lichterkette und Schnee im Hero,
// Christbaumkugel am Foto, Video als verpacktes Geschenk, solange es noch fehlt.
// Gestaltung: public/assets/weihnachten.css. Video-Einstellungen: lib/weihnachten.js.
import IC from "./icons";
import { WEIHNACHTEN } from "@/lib/weihnachten";

const { jahr: JAHR, neuesJahr: NEU } = WEIHNACHTEN;

const PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>`;

// Vierzackiger Funkelstern (Deko)
const FUNKELN = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0c.6 7.2 4.8 11.4 12 12-7.2.6-11.4 4.8-12 12-.6-7.2-4.8-11.4-12-12C7.2 11.4 11.4 7.2 12 0z"/></svg>`;

const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/* Lichterkette am oberen Rand des Heros: Girlanden zwischen Haken, Birnen
   entlang der Kurve (quadratische Bézierkurve). Breite 1440, wird auf kleinen
   Bildschirmen seitlich abgeschnitten statt verzerrt. */
function lichterkette() {
  const BREITE = 1440, SCHRITT = 180, OBEN = 2, DURCHHANG = 58;
  const farben = ["#EFA500", "#FFF1CC", "#FFC94A", "#FFF1CC"];
  let pfad = `M0 ${OBEN}`;
  let birnen = "";
  let n = 0;
  for (let x = 0; x < BREITE; x += SCHRITT) {
    const mx = x + SCHRITT / 2, ex = x + SCHRITT;
    pfad += ` Q${mx} ${DURCHHANG} ${ex} ${OBEN}`;
    for (const t of [0.17, 0.39, 0.61, 0.83]) {
      const bx = (1 - t) ** 2 * x + 2 * (1 - t) * t * mx + t * t * ex;
      const by = (1 - t) ** 2 * OBEN + 2 * (1 - t) * t * DURCHHANG + t * t * OBEN;
      const farbe = farben[n % farben.length];
      const verzoegerung = ((n * 0.73) % 3.2).toFixed(2);
      birnen += `<g class="wh-birne" style="animation-delay:-${verzoegerung}s" transform="translate(${bx.toFixed(1)} ${by.toFixed(1)})"><rect x="-2.6" y="-1" width="5.2" height="5" rx="1.2" fill="#33466b"/><ellipse cx="0" cy="10.5" rx="4.6" ry="7" fill="${farbe}" filter="url(#wh-gluehen)"/></g>`;
      n++;
    }
  }
  return `
    <svg class="wh-lichter" viewBox="0 0 ${BREITE} 80" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs><filter id="wh-gluehen" x="-150%" y="-100%" width="400%" height="300%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <path d="${pfad}" fill="none" stroke="#33466b" stroke-width="1.6"/>
      ${birnen}
    </svg>`;
}

// Schleife für das „Geschenk“ (Video-Platzhalter)
const SCHLEIFE = `
  <svg class="wh-schleife" viewBox="0 0 120 84" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="wh-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD36B"/><stop offset=".5" stop-color="#EFA500"/><stop offset="1" stop-color="#B97F00"/></linearGradient>
    </defs>
    <path d="M55 47 41 80l9-4 6 7 4-35z" fill="url(#wh-gold)"/>
    <path d="M65 47l14 33-9-4-6 7-4-35z" fill="url(#wh-gold)"/>
    <path d="M60 44C42 18 6 14 12 40c4 18 32 13 48 4z" fill="url(#wh-gold)"/>
    <path d="M60 44C78 18 114 14 108 40c-4 18-32 13-48 4z" fill="url(#wh-gold)"/>
    <path d="M60 44C46 29 25 27 26 38c1 8 18 9 34 6z" fill="#8a5e00" opacity=".35"/>
    <path d="M60 44C74 29 95 27 94 38c-1 8-18 9-34 6z" fill="#8a5e00" opacity=".35"/>
    <rect x="51" y="35" width="18" height="18" rx="6" fill="url(#wh-gold)"/>
    <rect x="51" y="35" width="18" height="18" rx="6" fill="none" stroke="#8a5e00" stroke-opacity=".35"/>
  </svg>`;

/* Video oder Platzhalter. video = { src, poster, dauer } oder null.
   Mit Video: Player wie beim Erklärvideo (Klassen .ev, Steuerung über
   components/ErklaervideoSteuerung.jsx), Play-Button mittig. */
function videoBereich(video) {
  if (video) {
    const dauer = video.dauer ? ` <small>${attr(video.dauer)}</small>` : "";
    return `
      <div class="ev wh-ev">
        <div class="ev-player wh-player">
          <video class="ev-video" src="${attr(video.src)}" controls playsinline preload="${video.poster ? "none" : "metadata"}"${video.poster ? ` poster="${attr(video.poster)}"` : ""} aria-label="Weihnachtsgruß ${JAHR} vom Team der NEST BildungsBar">
            Euer Browser kann das Video hier nicht abspielen. <a href="${attr(video.src)}">Video herunterladen</a>.
          </video>
          <button type="button" class="ev-start" data-ev-start><span class="ev-start-ic">${PLAY}</span>Weihnachtsgruß abspielen${dauer}</button>
        </div>
      </div>`;
  }
  // Platzhalter: verpacktes Geschenk mit Anhänger
  return `
      <div class="wh-player wh-paket">
        <span class="wh-band wh-band--senkrecht" aria-hidden="true"></span>
        <span class="wh-band wh-band--waagrecht" aria-hidden="true"></span>
        <div class="wh-paket-mitte">
          ${SCHLEIFE}
          <div class="wh-anhaenger">
            <span class="wh-anhaenger-kicker">Bald online</span>
            <b>Unser Weihnachtsvideo</b>
            <span>wird gerade noch verpackt.</span>
          </div>
        </div>
      </div>`;
}

export function weihnachtenHtml({ video }) {
  return `

  <!-- HERO (wie die anderen Seiten: Text links, Bild rechts): unser Tee als Weihnachtsgeschenk, dazu Lichterkette und Schnee -->
  <section class="hero wh-hero">
    ${lichterkette()}
    <span class="wh-schnee" aria-hidden="true"></span>
    <span class="wh-funkeln wh-funkeln--1" aria-hidden="true">${FUNKELN}</span>
    <span class="wh-funkeln wh-funkeln--2" aria-hidden="true">${FUNKELN}</span>
    <span class="wh-funkeln wh-funkeln--3" aria-hidden="true">${FUNKELN}</span>
    <div class="container"><div class="hero-inner">
      <div class="hero-text">
        <span class="hero-badge">Weihnachtsgruß ${JAHR}</span>
        <h1>Frohe Weihnachten<br /><em>und danke für ${JAHR}!</em></h1>
        <p class="lead">Ein Jahr voller Begegnungen in Schulen, Betrieben und unseren BildungsBars liegt hinter uns. Danke, dass ihr als Partner dabei wart! Wir haben euch einen kleinen Gruß mitgebracht.</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#video" data-ev-sprung="video">Weihnachtsgruß ansehen →</a>
          <a class="btn btn-ghost" href="#ausblick">Gemeinsam ins Jahr ${NEU}</a>
        </div>
      </div>
      <div class="hero-visual hero-visual--phone wh-hero-visual">
        <figure class="wh-tee">
          <span class="wh-tee-dreh">
            <img class="wh-tee-bild" src="/assets/img/weihnachten/tee-finnische-waldhuette.webp" width="430" height="960" fetchpriority="high" alt="Unser Weihnachtsgeschenk: Kräutertee „Finnische Waldhütte“ (Fichte und Blaubeere) in der Kraftpapiertüte mit NEST-BildungsBar-Etikett">
            <svg class="wh-tee-faden" viewBox="0 0 430 960" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M402 26C409 50 399 76 387 91" fill="none" stroke="#FFE7A8" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
            <span class="wh-tee-anhaenger" aria-hidden="true"><small>Für euch</small>Frohe Weihnachten!</span>
          </span>
          <figcaption class="wh-tee-text">Unser Weihnachtsgeschenk an euch: Kräutertee „Finnische Waldhütte“ mit Fichte und Blaubeere</figcaption>
        </figure>
        <div class="wh-float wh-float--top" aria-hidden="true"><span class="wh-float-ic">${IC.gift}</span><span><b>Unser Geschenk an euch</b><small>Tee „Finnische Waldhütte“</small></span></div>
        <div class="wh-float wh-float--bottom" aria-hidden="true"><span class="wh-float-ic wh-float-ic--navy">${IC.leaf}</span><span><b>Fichte &amp; Blaubeere</b><small>Kräutertee aus Wuppertal</small></span></div>
      </div>
    </div></div>
  </section>

  <!-- VIDEO · Weihnachtsgruß (solange das Video fehlt: verpacktes Geschenk als Platzhalter) -->
  <section class="bb-sec wh-video-sec" id="video">
    <div class="container">
      <div class="bb-head bb-head--center">
        <span class="bb-kicker wh-kicker">${IC.gift} Unser Weihnachtsgruß ${JAHR}</span>
        <h2 class="bb-h2">Ein kleiner Gruß <span class="bb-hl">von uns an euch</span></h2>
        <p class="bb-lead">Statt einer Karte gibt es dieses Jahr einen Gruß zum Anschauen. Macht den Ton an und schaut rein!</p>
      </div>
      <div class="wh-video">${videoBereich(video)}</div>
    </div>
  </section>

  <!-- GRUSS · Brief links, Foto mit Christbaumkugel rechts -->
  <section class="bb-sec bb-sec--band wh-brief-sec" id="gruss">
    <div class="container">
      <div class="bb-split">
        <div class="wh-brief">
          <span class="bb-kicker">Liebe Partnerinnen und Partner,</span>
          <h2 class="bb-h2">Danke, dass ihr <span class="bb-hl">mit uns ausbildet</span></h2>
          <div class="wh-brief-text">
            <p class="bb-p">${JAHR} war ein Jahr voller Begegnungen: in Klassenzimmern, bei NEST Explore, in unseren BildungsBars in Wuppertal, Essen, Solingen und Remscheid und bei unseren Veranstaltungen mit euch. Gemeinsam haben wir vielen jungen Menschen gezeigt, was in einer Ausbildung steckt.</p>
            <p class="bb-p">Das geht nur, weil ihr euch Zeit für junge Menschen nehmt, uns eure Türen öffnet und Ausbildung mit Herz macht. Dafür sagen wir von Herzen: Danke!</p>
            <p class="bb-p">Wir wünschen euch, euren Teams und euren Azubis frohe Weihnachten, erholsame Feiertage und einen guten Start in ein gesundes und erfolgreiches Jahr ${NEU}.</p>
          </div>
          <div class="wh-unterschrift">
            <div class="wh-avatare">
              <img src="/assets/img/team/patrick.jpg" alt="Patrick Nekola-Ossé" loading="lazy" width="48" height="48">
              <img src="/assets/img/team/mike.jpg" alt="Mike Stoeck" loading="lazy" width="48" height="48">
              <img src="/assets/img/team/pascal.png" alt="Pascal Lapuente" loading="lazy" width="48" height="48">
              <img src="/assets/img/team/sarah.jpg" alt="Sarah Dubois" loading="lazy" width="48" height="48">
              <img src="/assets/img/team/samuel.jpg" alt="Samuel Baukhage" loading="lazy" width="48" height="48">
              <img src="/assets/img/team/sevda.jpg" alt="Sevda Askin" loading="lazy" width="48" height="48">
            </div>
            <div class="wh-unterschrift-text"><span>Herzliche Grüße</span><b>Euer Team der NEST BildungsBar</b></div>
          </div>
        </div>
        <div class="wh-foto">
          <div class="bb-frame bb-frame--43"><img src="/assets/img/team/story-patrick-mike.jpg" alt="Patrick und Mike in der NEST BildungsBar" loading="lazy"></div>
          <span class="wh-kugel" aria-hidden="true"><span class="wh-kugel-text">Frohe<br />Weihnachten</span></span>
        </div>
      </div>
    </div>
  </section>

  <!-- DANKE · dunkle Sektion mit Schnee, Spalten mit Trennlinien -->
  <section class="bb-sec bb-sec--dark wh-danke-sec">
    <span class="wh-schnee wh-schnee--leise" aria-hidden="true"></span>
    <div class="container">
      <div class="bb-head bb-head--split">
        <div>
          <span class="bb-kicker">Wofür wir danke sagen</span>
          <h2 class="bb-h2">Ein Jahr, das ihr <span class="bb-hl">mitgestaltet habt</span></h2>
        </div>
        <p class="bb-lead">Hinter jeder guten Ausbildung stehen Menschen, die sich Zeit nehmen. Danke, dass ihr das ${JAHR} für so viele junge Menschen getan habt.</p>
      </div>
      <div class="bb-cols">
        <div class="bb-col"><span class="bb-col__ic">${IC.building}</span><div class="bb-col__body"><h3>Für offene Türen</h3><p>Ihr habt jungen Menschen gezeigt, wie Ausbildung bei euch aussieht: bei Schulbesuchen, bei NEST Explore und direkt bei euch im Betrieb.</p></div></div>
        <div class="bb-col"><span class="bb-col__ic">${IC.heart}</span><div class="bb-col__body"><h3>Für euer Vertrauen</h3><p>Ihr habt mit uns neue Wege ausprobiert und uns eure Fragen, Ideen und Azubis anvertraut.</p></div></div>
        <div class="bb-col"><span class="bb-col__ic">${IC.people}</span><div class="bb-col__body"><h3>Für den Austausch</h3><p>Beim Ausbildungsdialog, bei unseren Treffen und im Netzwerk habt ihr eure Erfahrungen geteilt. Davon profitieren alle.</p></div></div>
      </div>
    </div>
  </section>

  <!-- AUSBLICK · Navy-Karte mit Gold-Kante (wie auf den anderen Seiten) -->
  <section class="bb-sec" id="ausblick">
    <div class="container">
      <div class="bb-cta wh-cta">
        <span class="wh-funkeln wh-funkeln--cta1" aria-hidden="true">${FUNKELN}</span>
        <span class="wh-funkeln wh-funkeln--cta2" aria-hidden="true">${FUNKELN}</span>
        <div>
          <h2 class="bb-h2">Auf ein starkes Ausbildungs&shy;jahr <span class="bb-hl">${NEU}</span>!</h2>
          <p class="bb-lead">Lasst uns das neue Jahr gemeinsam planen: Im Jahresplanungsgespräch schauen wir, welche NEST Explore Termine und Workshops zu euch passen.</p>
          <p class="wh-cta-tee"><span class="wh-cta-tee-ic">${IC.gift}</span><span>Ihr wart beim Netzwerktreffen nicht dabei? Dann bringen wir euch euren Tee „Finnische Waldhütte“ zum Jahresgespräch mit.</span></p>
          <div class="bb-actions"><a class="bb-btn bb-btn--gold" href="/jahresgespraech">Jahresgespräch ${NEU} buchen</a><a class="bb-btn bb-btn--light" href="/partner-portal">Zum Partner-Login</a></div>
        </div>
        <div class="bb-cta__side">
          <div class="bb-cta__item"><a href="mailto:info@nest-bildungsbar.de"><small>E-Mail</small><b>info@nest-bildungsbar.de</b></a><span>Schreibt uns</span></div>
          <div class="bb-cta__item"><a href="tel:017641933496"><small>Telefon</small><b>0176 419 334 96</b></a><span>Ruft uns an</span></div>
        </div>
      </div>
    </div>
  </section>

`;
}
