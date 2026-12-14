// Dominios de cada web (domains.json, mantenido por la action de dominios).
// Se usa el primero que responde; los demás son alternativas.

import DOMAINS from "../../domains.json";
import { request, origin, log } from "./http.js";

const cache = {};

export function domainsOf(id) {
  const site = DOMAINS.sites[id];
  if (!site) throw new Error("sitio sin dominios: " + id);
  return site.domains;
}

export function primaryDomain(id) {
  return domainsOf(id)[0];
}

function blocked(status, text) {
  return (status === 403 || status === 503) && /Just a moment|cf-chl|DDoS-Guard|Attention Required/i.test(text.slice(0, 3000));
}

// Devuelve { base, html } del primer dominio que responde (siguiendo las
// redirecciones). Si ninguno responde, el primero de la lista.
export async function siteBase(id) {
  if (cache[id]) return cache[id];
  const site = DOMAINS.sites[id];
  // Con un solo dominio no hace falta probarlo antes: se ahorra una petición.
  if (site.domains.length === 1) {
    cache[id] = { base: site.domains[0], html: "" };
    return cache[id];
  }
  for (const d of site.domains) {
    try {
      const res = await request(d + (site.path || "/"), { headers: site.headers || {}, timeout: 6000 });
      const html = await res.text();
      if (res.ok && !blocked(res.status, html)) {
        cache[id] = { base: origin(res.url || d) || d, html };
        if (d !== site.domains[0]) log("dominio alternativo", cache[id].base);
        return cache[id];
      }
      log("dominio no responde", d, res.status);
    } catch (e) {
      log("dominio falla", d, e && e.message);
    }
  }
  cache[id] = { base: site.domains[0], html: "" };
  return cache[id];
}
