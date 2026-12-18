// PelisflixHD (películas y series). Busca por título, comprueba el año en la
// ficha y lee los servidores, agrupados en pestañas por idioma ("Español
// Castellano", "Español Latino", "Subtitulado").

import { defineProvider } from "../core/provider.js";
import { primaryDomain, siteText } from "../core/domains.js";
import { getText, request, log, decodeHtml, absolute, allMatches, origin } from "../core/http.js";
import { queries, titleMatches, yearMatches, pad2 } from "../core/tmdb.js";
import { resolveServers, spanishLang, findFirst } from "../core/site.js";

// Dominio: el de domains.json en uso (cambia solo si el principal falla).
async function siteBase() {
  return primaryDomain("pelisflixhd");
}

function pageYear(html) {
  return (html.match(/itemprop="datePublished"[^>]*>\s*(?:[^<]*?)(\d{4})/) || html.match(/datePublished"\s*content="(\d{4})/) || [])[1];
}

async function findItem(ctx) {
  const kind = ctx.isMovie ? "pelicula" : "serie";
  return findFirst(
    queries(ctx, ["es", "original"]),
    async (q) => {
      const html = await siteText("pelisflixhd", `/busqueda/${encodeURIComponent(q)}`);
      const B = primaryDomain("pelisflixhd");
      return allMatches(html, new RegExp(`<a href="(/${kind}/[^"]+)">[\\s\\S]*?<div class="item-detail"><p>([^<]+)</p>`))
        .map((m) => ({ href: absolute(B, m[1]), title: decodeHtml(m[2]) }))
        .filter((c) => titleMatches(c.title, ctx))
        .slice(0, 3);
    },
    async (c) => {
      const page = await getText(c.href);
      return yearMatches(pageYear(page), ctx) ? { url: c.href, html: page } : null;
    }
  );
}

function serversFrom(html) {
  const list = [];
  for (const tab of html.split(/class="tab-video-item"/).slice(1)) {
    const label = decodeHtml((tab.match(/class="tab-item-name">\s*([^<]+)/) || [])[1] || "");
    const lang = spanishLang(label, "es-lat");
    for (const m of allMatches(tab, /data-server="([A-Za-z0-9+/=]+)"/)) {
      try {
        list.push({ lang, url: atob(m[1]).trim() });
      } catch (_) {}
    }
  }
  return list;
}

async function run(ctx) {
  const item = await findItem(ctx);
  if (!item) {
    log("no encontrada");
    return [];
  }
  const B = await siteBase();
  let html = item.html;
  if (!ctx.isMovie) {
    const seasonUrl = allMatches(html, /href="([^"]*\/temporada\/[^"]+)"/)
      .map((m) => absolute(B, m[1]))
      .find((u) => new RegExp(`-${ctx.season}/?$`).test(u));
    if (!seasonUrl) {
      log("temporada no encontrada", ctx.season);
      return [];
    }
    const season = await getText(seasonUrl);
    const code = new RegExp(`\\b${ctx.season}x${pad2(ctx.episode)}\\b|\\b${ctx.season}x${ctx.episode}\\b`, "i");
    const ep = allMatches(season, /<a[^>]+href="([^"]*\/episodio\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/).find((m) => code.test(m[2].replace(/<[^>]+>/g, " ")) || new RegExp(`-${ctx.season}x${ctx.episode}/?$`).test(m[1]));
    if (!ep) {
      log("episodio no encontrado", ctx.episode);
      return [];
    }
    html = await getText(absolute(B, ep[1]));
  }
  return resolveServers(ctx, serversFrom(html), { source: "PelisflixHD", providerId: "pelisflixhd", referer: B + "/", perLang: 2 });
}

export const getStreams = defineProvider({ id: "pelisflixhd", kind: "tmdb", run });
