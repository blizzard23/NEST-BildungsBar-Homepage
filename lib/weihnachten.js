// Weihnachtsgruß an unsere Partner (/weihnachten).
//
// VIDEO EINSETZEN – zwei Wege:
//  1. Datei unter genau diesem Namen ablegen:
//       public/assets/video/weihnachtsgruss-2026.mp4   (MP4/H.264, 16:9)
//       public/assets/video/weihnachtsgruss-2026.jpg   (optional: Vorschaubild, 1920×1080)
//     Beim nächsten Deploy erkennt die Seite die Dateien und zeigt das Video
//     statt des Platzhalters (app/weihnachten/page.jsx prüft das beim Build).
//  2. Oder unten bei `src` eine Adresse eintragen, z. B. eine öffentliche
//     Supabase-Storage-URL (sinnvoll ab ca. 90 MB: GitHub nimmt keine Dateien über 100 MB,
//     im Browser-Upload von GitHub sogar nur bis 25 MB).
//
// Solange beides fehlt, zeigt die Seite den Platzhalter („wird noch verpackt“).

export const WEIHNACHTEN = {
  jahr: 2026,
  neuesJahr: 2027,
  video: {
    // Standard-Dateien (Weg 1). Nur ändern, wenn das Video anders heißen soll.
    datei: "/assets/video/weihnachtsgruss-2026.mp4",
    vorschau: "/assets/video/weihnachtsgruss-2026.jpg",
    // Weg 2: feste Adresse. Leer lassen, wenn die Datei im Repo liegt.
    src: "",
    poster: "",
    // Länge für den Play-Button, z. B. "1:45". Leer lassen = keine Angabe.
    dauer: "1:11",
  },
};
