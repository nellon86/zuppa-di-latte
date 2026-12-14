// Utilidades para scrapers de webs (búsqueda por título y servidores).

import { extract, isSupported, hostRank } from "./extractors.js";
import { makeStream } from "./streams.js";
import { settle, log, limitServers } from "./http.js";

// Extrae y formatea una lista de {url, lang} sin repetir servidores de más:
// como mucho `perLang` enlaces por idioma, empezando por los más fiables.
export async function resolveServers(ctx, list, { source, providerId, referer, perLang = 3 }) {
  const seen = new Set();
  const count = {};
  const picked0 = list
    .filter((s) => s && s.url && isSupported(s.url))
    .sort((a, b) => hostRank(a.url) - hostRank(b.url))
    .filter((s) => {
      if (seen.has(s.url)) return false;
      seen.add(s.url);
      count[s.lang] = (count[s.lang] || 0) + 1;
      return count[s.lang] <= perLang;
    });
  // Sin temporizadores (Nuvio TV) las peticiones van en fila: menos servidores.
  const picked = limitServers(picked0, 4);
  log("servidores", list.length, "usados", picked.length);
  const results = await settle(picked.map((s) => extract(s.url, s.referer || referer)));
  return results
    .map((r, i) =>
      r
        ? makeStream(ctx, {
            lang: picked[i].lang,
            source,
            server: r.server,
            providerId,
            url: r.url,
            quality: r.quality,
            format: r.format,
            headers: r.headers,
          })
        : null
    )
    .filter(Boolean);
}

// Idioma a partir de un texto de la web ("Latino", "Castellano", "Sub"...).
export function spanishLang(text, fallback = "es-lat") {
  const t = String(text || "").toLowerCase();
  if (/sub|vose|original|ingl[eé]s|english/.test(t)) return "es-sub";
  if (/castellano|espa[nñ]a|\besp\b|spain|cast\b/.test(t)) return "es-cast";
  if (/latino|lat\b|mexic/.test(t)) return "es-lat";
  return fallback;
}
