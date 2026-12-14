// Accès sans limite à « Importer mon plan », réservé aux fondateurs (voir app/api/plan/route.ts).
// Le code s'enregistre dans ce navigateur en ouvrant une fois le site avec ?acces-plans=<code>.
const CLE = 'mm_acces_plans';

/** En-têtes à joindre aux appels de /api/plan (vide pour un visiteur) */
export function enTetesAcces(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('acces-plans');
    if (code !== null) {
      if (code) localStorage.setItem(CLE, code);
      else localStorage.removeItem(CLE);
      // le code ne reste pas dans la barre d'adresse
      url.searchParams.delete('acces-plans');
      window.history.replaceState(window.history.state, '', url.toString());
    }
    const enregistre = localStorage.getItem(CLE);
    return enregistre ? { 'x-mm-acces': enregistre } : {};
  } catch {
    return {};
  }
}
