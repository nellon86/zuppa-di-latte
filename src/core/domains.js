// Dominios de cada web (domains.json, mantenido por la action de dominios).
// Se usa el primero sin comprobarlo antes; si una petición a la web falla
// (no conecta, error 5xx o bloqueo), se repite con el siguiente dominio y,
// si funciona, se queda ese para el resto de la ejecución.

import DOMAINS from "../../domains.json";
import { request, origin, log } from "./http.js";

const chosen = {};

export function domainsOf(id) {
  const site = DOMAINS.sites[id];
  if (!site) throw new Error("sitio sin dominios: " + id);
  return site.domains;
}

export function primaryDomain(id) {
  return chosen[id] || domainsOf(id)[0];
}

function blocked(status, text) {
  return (status === 403 || status === 503) && /Just a moment|cf-chl|DDoS-Guard|Attention Required/i.test(text.slice(0, 3000));
}

// Dominio en uso (sin petición previa).
export async function siteBase(id) {
  return { base: primaryDomain(id), html: "" };
}

// Petición a una ruta de la web con cambio de dominio si falla.
// Devuelve { base, status, ok, text, url } o null si ningún dominio responde.
// Un 404 cuenta como respuesta válida: el dominio funciona, la página no existe.
export async function siteFetch(id, path, opts = {}) {
  const list = domainsOf(id);
  const first = primaryDomain(id);
  const order = [first].concat(list.filter((d) => d !== first));
  for (const d of order) {
    try {
      const res = await request(d + path, opts);
      const text = await res.text();
      if (res.status >= 500 || blocked(res.status, text)) {
        log("dominio no responde", d, res.status);
        continue;
      }
      const base = origin(res.url || d) || d;
      if (d !== list[0] && !chosen[id]) log("dominio alternativo", base);
      chosen[id] = base;
      return { base, status: res.status, ok: res.ok, text, url: res.url || d + path };
    } catch (e) {
      log("dominio falla", d, e && e.message);
    }
  }
  return null;
}

// Igual, solo el texto ("" si falla).
export async function siteText(id, path, opts) {
  const r = await siteFetch(id, path, opts);
  return r && r.ok ? r.text : "";
}
