// CB01 (italiano). Su buscador está detrás de Cloudflare, pero las fichas no:
// las direcciones siguen el patrón "/titolo-año/" (películas) y
// "/serietv/titolo/" (series), así que se prueba directamente. Solo se usan
// los enlaces de MixDrop (vía StayOnline); MaxStream pasa por uprot, que
// necesita claves privadas.

import { defineProvider } from "../core/provider.js";
import { request, getText, log, decodeHtml, allMatches, origin } from "../core/http.js";
import { queries, slugify, titleMatches, pad2 } from "../core/tmdb.js";
import { resolveServers } from "../core/site.js";

const START = "https://cb01official.uno";
let base = null;

async function siteBase() {
  if (base) return base;
  const res = await request(START + "/", { timeout: 8000 });
  base = origin(res.url || START) || START;
  return base;
}

async function tryPage(url) {
  const res = await request(url, { timeout: 7000 }).catch(() => null);
  if (!res || !res.ok) return null;
  const html = await res.text();
  if (/Just a moment/i.test(html.slice(0, 2000))) return null;
  return { url: res.url || url, html };
}

function pageTitle(html) {
  return decodeHtml((html.match(/<span class="breadcrumb_last"[^>]*>([^<]+)/) || html.match(/<h1[^>]*>([^<]+)/) || [])[1] || "");
}

async function findMovie(ctx) {
  const B = await siteBase();
  const tried = new Set();
  for (const t of queries(ctx, ["it", "original", "en"])) {
    for (const y of [ctx.year, ctx.year - 1, ctx.year + 1]) {
      const slug = `${slugify(t)}-${y}`;
      if (tried.has(slug)) continue;
      tried.add(slug);
      const page = await tryPage(`${B}/${slug}/`);
      if (!page) continue;
      const title = pageTitle(page.html).replace(/\s*\[[^\]]*\]/g, "").replace(/\s*\(\d{4}\)\s*$/, "");
      if (titleMatches(title, ctx) || page.url.includes(slugify(t))) return page;
    }
  }
  return null;
}

async function findSeries(ctx) {
  const B = await siteBase();
  for (const t of queries(ctx, ["it", "original", "en"])) {
    for (const slug of [slugify(t), `${slugify(t)}-${ctx.year}`]) {
      const page = await tryPage(`${B}/serietv/${slug}/`);
      if (!page) continue;
      const years = allMatches(page.html, /\/serietv\/category\/(\d{4})\//).map((m) => Number(m[1]));
      if (!years.length || years.some((y) => Math.abs(y - ctx.year) <= 1)) return page;
    }
  }
  return null;
}

function isSub(text) {
  return /sub[\s.-]*ita/i.test(text);
}

async function run(ctx) {
  const B = await siteBase();
  const list = [];
  if (ctx.isMovie) {
    const page = await findMovie(ctx);
    if (!page) {
      log("no encontrada");
      return [];
    }
    const lang = isSub(pageTitle(page.html) + " " + page.url) ? "it-sub" : "it-dub";
    for (const m of allMatches(page.html, /<a href="(https?:\/\/stayonline\.pro\/[^"]+)"[^>]*>\s*Mixdrop\s*<\/a>/i)) list.push({ lang, url: m[1] });
  } else {
    const page = await findSeries(ctx);
    if (!page) {
      log("no encontrada");
      return [];
    }
    const code = new RegExp(`(?:^|>|\\s)${ctx.season}(?:&#215;|×|x)${pad2(ctx.episode)}\\b`);
    for (const wrap of page.html.split(/<div class="sp-wrap/).slice(1)) {
      const head = decodeHtml((wrap.match(/class="sp-head[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "").trim();
      const lang = isSub(head) ? "it-sub" : "it-dub";
      for (const line of wrap.split(/<\/p>/)) {
        if (!code.test(line)) continue;
        for (const m of allMatches(line, /<a href="([^"]+)"[^>]*>\s*Mixdrop\s*<\/a>/i)) list.push({ lang, url: decodeHtml(m[1]) });
      }
    }
    if (!list.length) log("episodio sin MixDrop", ctx.season, ctx.episode);
  }
  return resolveServers({ ...ctx, display: ctx.title.it || ctx.title.original || ctx.display }, list, { source: "CB01", providerId: "cb01", referer: `${B}/`, perLang: 2 });
}

export const getStreams = defineProvider({ id: "cb01", kind: "tmdb", run });
