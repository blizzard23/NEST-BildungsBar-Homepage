"use client";

import { useState } from "react";

export default function Login({ eingerichtet, titel = "Vertriebscockpit" }) {
  const [passwort, setPasswort] = useState("");
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(false);

  async function anmelden(e) {
    e.preventDefault();
    if (!passwort || laedt) return;
    setLaedt(true);
    setFehler("");
    try {
      const res = await fetch("/api/vertrieb/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passwort }),
      });
      if (res.ok) {
        window.location.reload();
        return;
      }
      const j = await res.json().catch(() => ({}));
      setFehler(j.error || "Anmeldung fehlgeschlagen.");
    } catch {
      setFehler("Keine Verbindung. Bitte erneut versuchen.");
    }
    setLaedt(false);
  }

  return (
    <main className="vc-login">
      <div className="vc-login-karte">
        <span className="vc-eyebrow">Intern · NEST-Team</span>
        <h1>{titel}</h1>
        {eingerichtet ? (
          <>
            <p>Bitte meldet euch mit dem Team-Passwort an.</p>
            <form onSubmit={anmelden} className="vc-login-form">
              <label htmlFor="vc-pw">Passwort</label>
              <input
                id="vc-pw"
                type="password"
                autoComplete="current-password"
                value={passwort}
                onChange={(e) => setPasswort(e.target.value)}
                autoFocus
                required
              />
              {fehler ? (
                <p className="vc-login-fehler" role="alert">
                  {fehler}
                </p>
              ) : null}
              <button type="submit" className="vc-btn vc-btn--gold vc-btn--block" disabled={laedt}>
                {laedt ? "Prüfe …" : "Anmelden"}
              </button>
            </form>
          </>
        ) : (
          <p className="vc-login-hinweis">
            Der Zugang ist noch nicht eingerichtet. In Vercel muss die Umgebungsvariable{" "}
            <code>VERTRIEB_PASSWORT</code> (mindestens 8 Zeichen) gesetzt sein, danach neu deployen.
          </p>
        )}
      </div>
    </main>
  );
}
