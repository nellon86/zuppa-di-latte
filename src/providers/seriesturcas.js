// SeriesTurcas (series turcas subtituladas al español). Los títulos de la web
// son "Original turco (Traducción)": coincide cualquiera de las dos partes.
// Los capítulos van numerados de seguido, sin temporadas.

import { defineProvider } from "../core/provider.js";
import { primaryDomain, siteText } from "../core/domains.js";
import { getText, request, log, decodeHtml, absolute, allMatches, origin } from "../core/http.js";
import { queries, titleMatches, yearMatches, absoluteEpisode } from "../core/tmdb.js";
import { resolveServers, findFirst } from "../core/site.js";

// Dominio: el de domains.json en uso (cambia solo si el principal falla).
async function siteBase() {
  return primaryDomain("seriesturcas");
}

function matches(title, ctx) {
  const parts = [title].concat((title.match(/^(.*?)\s*\((.*)\)\s*$/) || []).slice(1));
  return parts.some((p) => p && titleMatches(p, ctx));
}

async function findSeries(ctx) {
  return findFirst(
    queries(ctx, ["original", "es", "en"]),
    async (q) => {
      const html = await siteText("seriesturcas", `/?s=${encodeURIComponent(q)}`);
      const B = primaryDomain("seriesturcas");
      return allMatches(html, /<a class="title"[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/)
        .map((m) => ({ href: absolute(B, m[1]), title: decodeHtml(m[2]) }))
        .filter((c) => matches(c.title, ctx))
        .slice(0, 3);
    },
    async (c) => {
      const page = await getText(c.href);
      // El menú también enlaza años: se busca solo en el bloque de la ficha.
      const info = page.slice(Math.max(0, page.indexOf("watch-extra")));
      const year = (info.match(/href="[^"]*\/ano\/(\d{4})/) || [])[1];
      return yearMatches(year, ctx) ? { url: c.href, html: page } : null;
    }
  );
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
  return resolveServers(ctx, list, { source: "SeriesTurcas", providerId: "seriesturcas", referer: B + "/", perLang: 2 });
}

export const getStreams = defineProvider({ id: "seriesturcas", kind: "tmdb", run, diag: ["119267", "tv", 1, 2] });
