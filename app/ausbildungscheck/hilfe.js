/* Navigation über den URL-Anker: #/gespraech/<id>/<schritt>, #/ergebnis/<id>, #/auswertung … */
export function geheZu(pfad) {
  window.location.hash = pfad ? `/${pfad}` : "/";
}
