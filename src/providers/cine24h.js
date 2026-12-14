// Cine24h (películas y series). Busca por título, comprueba el año en la
// ficha y lee las opciones del reproductor: cada botón indica el idioma
// (LAT, ESP/CAST, SUB) y lleva en base64 una página "trembed" con el iframe
// del servidor real.

import { defineProvider } from "../core/provider.js";
import { siteBase, primaryDomain } from "../core/domains.js";
import { getText, log, decodeHtml, allMatches, settle } from "../core/http.js";
import { queries, titleMatches, yearMatches } from "../core/tmdb.js";
import { resolveServers, spanishLang } from "../core/site.js";

// Dominio: el primero de domains.json que responde (se fija al empezar).
let BASE = primaryDomain("cine24h");
const HEADERS = { Referer: `${BASE}/` };

function pageYear(html) {
  return (html.match(/class="Date[^"]*"[^>]*>\s*(\d{4})/) || [])[1];
}

async function findItem(ctx) {
  const kind = ctx.isMovie ? "peliculas" : "series";
  for (const q of queries(ctx, ["es", "original"])) {
    const html = await getText(`${BASE}/?s=${encodeURIComponent(q)}`, { headers: HEADERS }).catch(() => "");
    const cands = allMatches(html, /<article class="TPost[^"]*">\s*<a href="([^"]+)"[\s\S]*?<h2[^>]*>([^<]+)<\/h2>/)
      .map((m) => ({ href: m[1], title: decodeHtml(m[2]) }))
      .filter((c) => c.href.includes(`/${kind}/`) && titleMatches(c.title, ctx));
    for (const c of cands.slice(0, 3)) {
      const page = await getText(c.href, { headers: HEADERS }).catch(() => "");
      if (yearMatches(pageYear(page), ctx)) return { url: c.href, html: page };
    }
  }
  return null;
}

async function serversFrom(html) {
  const opts = allMatches(html, /<li[^>]+data-src="([A-Za-z0-9+/=]+)"[^>]*>([\s\S]*?)<\/li>/).map((m) => {
    let url = "";
    try {
      url = atob(m[1]);
    } catch (_) {}
    const label = m[2].replace(/<span class="nmopt">[^<]*<\/span>/, "").replace(/<[^>]+>/g, " ");
    return { url, lang: spanishLang(label, "es-lat") };
  });
  // Cada opción es una página "?trembed=" con el iframe del servidor.
  const frames = await settle(opts.map((o) => (o.url ? getText(o.url, { headers: HEADERS, timeout: 6000 }) : null)));
  return opts
    .map((o, i) => ({ lang: o.lang, url: decodeHtml(((frames[i] || "").match(/<iframe[^>]+src=["']([^"']+)["']/i) || [])[1] || "") }))
    .filter((x) => /^https?:/.test(x.url));
}

async function run(ctx) {
  BASE = (await siteBase("cine24h")).base;
  HEADERS.Referer = `${BASE}/`;
  const item = await findItem(ctx);
  if (!item) {
    log("no encontrada");
    return [];
  }
  let html = item.html;
  if (!ctx.isMovie) {
    // Temporadas en bloques ".AABox" con el número al final del título.
    let ep = null;
    for (const box of html.split(/class="[^"]*AABox[^"]*"/).slice(1)) {
      const title = ((box.match(/class="Title[^"]*"[^>]*>([^<]+)/) || [])[1] || "").trim();
      if (Number((title.match(/(\d+)\s*$/) || [])[1]) !== ctx.season) continue;
      for (const row of box.split(/<tr\b/).slice(1)) {
        const num = Number((row.match(/class="Num">\s*(\d+)/) || [])[1]);
        const href = (row.match(/<a href="([^"]+)"/) || [])[1];
        if (num === ctx.episode && href) ep = href;
      }
    }
    if (!ep) {
      log("episodio no encontrado", ctx.season, ctx.episode);
      return [];
    }
    html = await getText(ep, { headers: HEADERS });
  }
  const list = await serversFrom(html);
  return resolveServers(ctx, list, { source: "Cine24h", providerId: "cine24h", referer: `${BASE}/`, perLang: 3 });
}

export const getStreams = defineProvider({ id: "cine24h", kind: "tmdb", run });
