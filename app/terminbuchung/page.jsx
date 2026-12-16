import html from "@/content/terminbuchung";
import { whatsappKonfiguriert, whatsappWartelisteKonfiguriert } from "@/lib/whatsapp";

export const metadata = { title: "Termin buchen – kostenfreie Beratung | NEST BildungsBar" };

// Die WhatsApp-Erinnerung (Checkbox + Hinweise zwischen <!--WA--> und <!--/WA-->)
// erscheint nur, wenn der WhatsApp-Versand eingerichtet ist. Nach dem Setzen der
// WHATSAPP_*-Variablen in Vercel einmal neu deployen.
// Dasselbe für die WhatsApp-Option der Warteliste (<!--WAW-->), die zusätzlich
// das Template WHATSAPP_TEMPLATE_WARTELISTE braucht.
let seite = whatsappKonfiguriert() ? html : html.replace(/<!--WA-->[\s\S]*?<!--\/WA-->/g, "");
if (!whatsappWartelisteKonfiguriert()) seite = seite.replace(/<!--WAW-->[\s\S]*?<!--\/WAW-->/g, "");

export default function Page() {
  return <div dangerouslySetInnerHTML={{ __html: seite }} />;
}
