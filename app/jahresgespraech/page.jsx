import { heroHtml, detailsHtml } from "@/content/jahresgespraech";
import JahresgespraechBuchung from "@/components/JahresgespraechBuchung";

export const metadata = {
  title: "Jahresplanungsgespräch 2027 – Wunschtermin wählen | NEST BildungsBar",
  description:
    "Lass uns gemeinsam dein Ausbildungsjahr 2027 planen: In 60 Minuten schauen wir bei dir vor Ort, welche NEST Explore Termine und Workshops zu dir passen. Wunschtermin direkt im Kalender wählen.",
};

// Wie im Root-Layout: Cache-Busting über den Commit-SHA.
const V = (process.env.VERCEL_GIT_COMMIT_SHA || "dev").slice(0, 8);

export default function Page() {
  return (
    <>
      {/* bb.css lädt das Root-Layout; hier nur die seitenspezifischen Ergänzungen */}
      <link rel="stylesheet" href={`/assets/jahresgespraech.css?v=${V}`} />
      <div dangerouslySetInnerHTML={{ __html: heroHtml }} />

      {/* KALENDER · Buchungskarte: Termindetails links, Wunschtermin rechts */}
      <section className="bb-sec bb-sec--band jg-book-sec" id="kalender">
        <div className="container jg-container">
          <div className="jg-book">
            <aside className="jg-details" dangerouslySetInnerHTML={{ __html: detailsHtml }} />
            <JahresgespraechBuchung />
          </div>
        </div>
      </section>
    </>
  );
}
