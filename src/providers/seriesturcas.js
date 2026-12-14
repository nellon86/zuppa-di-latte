// SeriesTurcas (series turcas subtituladas al español). Los títulos de la web
// son "Original turco (Traducción)": coincide cualquiera de las dos partes.
// Los capítulos van numerados de seguido, sin temporadas.

import { defineProvider } from "../core/provider.js";
import { getText, request, log, decodeHtml, absolute, allMatches, origin } from "../core/http.js";
import { queries, titleMatches, yearMatches, absoluteEpisode } from "../core/tmdb.js";
import { resolveServers } from "../core/site.js";

const START = "https://tbg.seriesturcastv.to";
let base = null;

async function siteBase() {
  if (base) return base;
  const res = await request(START + "/home/", { timeout: 8000 });
  base = origin(res.url || START) || START;
  return base;
}

function matches(title, ctx) {
  const parts = [title].concat((title.match(/^(.*?)\s*\((.*)\)\s*$/) || []).slice(1));
  return parts.some((p) => p && titleMatches(p, ctx));
}

async function findSeries(ctx) {
  const B = await siteBase();
  for (const q of queries(ctx, ["original", "es", "en"])) {
    const html = await getText(`${B}/?s=${encodeURIComponent(q)}`).catch(() => "");
    const cands = allMatches(html, /<a class="title"[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/)
      .map((m) => ({ href: absolute(B, m[1]), title: decodeHtml(m[2]) }))
      .filter((c) => matches(c.title, ctx));
    for (const c of cands.slice(0, 3)) {
      const page = await getText(c.href).catch(() => "");
      // El menú también enlaza años: se busca solo en el bloque de la ficha.
      const info = page.slice(Math.max(0, page.indexOf("watch-extra")));
      const year = (info.match(/href="[^"]*\/ano\/(\d{4})/) || [])[1];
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
  const n = absoluteEpisode(ctx);
  const ep = allMatches(show.html, /<a[^>]+class="[^"]*episod[^"]*"[^>]+href="([^"]+)"|<a[^>]+href="([^"]+)"[^>]+class="[^"]*episod[^"]*"/)
    .map((m) => absolute(B, m[1] || m[2]))
    .find((u) => new RegExp(`capitulo-${n}/?$`).test(u));
  if (!ep) {
    log("capítulo no encontrado", n);
    return [];
  }
  const html = await getText(ep);
  const list = allMatches(html, /class="dl-contenti"[\s\S]*?<a href="([^"]+)"/).map((m) => ({ lang: "es-sub", url: decodeHtml(m[1]) }));
  return resolveServers(ctx, list, { source: "SeriesTurcas", providerId: "seriesturcas", referer: B + "/", perLang: 3 });
}

export const getStreams = defineProvider({ id: "seriesturcas", kind: "tmdb", run, diag: ["119267", "tv", 1, 2] });
