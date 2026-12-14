import fs from "node:fs";
import path from "node:path";
import { weihnachtenHtml } from "@/content/weihnachten";
import { WEIHNACHTEN } from "@/lib/weihnachten";
import ErklaervideoSteuerung from "@/components/ErklaervideoSteuerung";

export const metadata = {
  title: `Frohe Weihnachten ${WEIHNACHTEN.jahr} – Danke an unsere Partner | NEST BildungsBar`,
  description: `Unser Weihnachtsgruß an alle NEST-Partner: Danke für ein starkes Jahr ${WEIHNACHTEN.jahr}! Frohe Festtage und einen guten Start in ${WEIHNACHTEN.neuesJahr}.`,
};

// Die Seite wird beim Build erzeugt: Dort liegt public/ im Dateisystem, und die
// Prüfung unten erkennt ein hochgeladenes Video.
export const dynamic = "force-static";

// Wie im Root-Layout: Cache-Busting über den Commit-SHA.
const V = (process.env.VERCEL_GIT_COMMIT_SHA || "dev").slice(0, 8);

function liegtImRepo(url) {
  if (!url || !url.startsWith("/")) return false;
  try {
    return fs.statSync(path.join(process.cwd(), "public", url)).isFile();
  } catch {
    return false;
  }
}

// Video aus lib/weihnachten.js: feste Adresse (src) oder hochgeladene Datei.
// null = noch kein Video, die Seite zeigt den Platzhalter.
function weihnachtsvideo() {
  const v = WEIHNACHTEN.video;
  const src = v.src || (liegtImRepo(v.datei) ? v.datei : "");
  if (!src) return null;
  const poster = v.poster || (liegtImRepo(v.vorschau) ? v.vorschau : "");
  return { src, poster, dauer: v.dauer };
}

export default function Page() {
  const video = weihnachtsvideo();
  return (
    <>
      {/* bb.css lädt das Root-Layout; hier nur die seitenspezifischen Ergänzungen */}
      <link rel="stylesheet" href={`/assets/weihnachten.css?v=${V}`} />
      <div dangerouslySetInnerHTML={{ __html: weihnachtenHtml({ video }) }} />
      {video && <ErklaervideoSteuerung />}
    </>
  );
}
