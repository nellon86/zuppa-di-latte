// SeriesFlix (solo series). Busca por título, comprueba el año en la ficha y
// abre el episodio: los servidores van agrupados por idioma (CASTELLANO,
// LATINO, SUBTITULADO) y codificados en base64.

import { defineProvider } from "../core/provider.js";
import { getText, request, log, decodeHtml, absolute, allMatches, origin } from "../core/http.js";
import { queries, titleMatches, yearMatches } from "../core/tmdb.js";
import { resolveServers, spanishLang } from "../core/site.js";

const START = "https://seriesflixhd.lol";
let base = null;

// El dominio cambia a menudo: se sigue la redirección del dominio conocido.
async function siteBase() {
  if (base) return base;
  const res = await request(START + "/", { timeout: 8000 });
  base = origin(res.url || START) || START;
  return base;
}

async function findSeries(ctx) {
  const B = await siteBase();
  for (const q of queries(ctx, ["es", "original", "en"])) {
    const html = await getText(`${B}/?s=${encodeURIComponent(q)}`).catch(() => "");
    const cands = allMatches(html, /<article class="TPost B">\s*<a href="([^"]+)"[\s\S]*?<h2 class="Title">([^<]+)<\/h2>/)
      .map((m) => ({ href: absolute(B, m[1]), title: decodeHtml(m[2]) }))
      .filter((c) => /\/serie\//.test(c.href) && titleMatches(c.title, ctx));
    for (const c of cands.slice(0, 3)) {
      const page = await getText(c.href).catch(() => "");
      const year = (page.match(/<span class="Date">(\d{4})<\/span>/) || [])[1];
      if (yearMatches(year, ctx)) return { url: c.href, html: page };
    }
  }
  return null;
}

async function run(ctx) {
  if (ctx.isMovie) return [];
  const show = await findSeries(ctx);
  if (!show) {
    log("no encontrada");
    return [];
  }
  const B = await siteBase();
  const seasonUrl = allMatches(show.html, /href="([^"]*\/temporada\/[^"]+)"/)
    .map((m) => absolute(B, m[1]))
    .find((u) => new RegExp(`-${ctx.season}/?$`).test(u));
  if (!seasonUrl) {
    log("temporada no encontrada", ctx.season);
    return [];
  }
  const season = await getText(seasonUrl);
  let epUrl = null;
  for (const row of season.split(/<tr\b/).slice(1)) {
    const num = Number((row.match(/<span class="Num">(\d+)<\/span>/) || [])[1]);
    const href = (row.match(/class="MvTbTtl"[\s\S]*?<a href="([^"]+)"/) || [])[1];
    if (num === ctx.episode && href) {
      epUrl = absolute(B, href);
      break;
    }
  }
  if (!epUrl) {
    log("episodio no encontrado", ctx.episode);
    return [];
  }
  const html = await getText(epUrl);
  const list = [];
  // Cada grupo: <div class="drpdn"><button class="bstd">IDIOMA</button> ... data-url="base64"
  for (const group of html.split(/class="drpdn"/).slice(1)) {
    const label = decodeHtml((group.match(/class="bstd[^"]*"[^>]*>([\s\S]*?)<\/button>/) || [])[1] || "").replace(/<[^>]+>/g, "");
    const lang = spanishLang(label, "es-lat");
    for (const m of allMatches(group, /data-url="([A-Za-z0-9+/=]+)"/)) {
      try {
        list.push({ lang, url: atob(m[1]).trim() });
      } catch (_) {}
    }
  }
  return resolveServers(ctx, list, { source: "SeriesFlix", providerId: "seriesflix", referer: B + "/", perLang: 2 });
}

export const getStreams = defineProvider({ id: "seriesflix", kind: "tmdb", run, diag: ["1396", "tv", 1, 1] });
