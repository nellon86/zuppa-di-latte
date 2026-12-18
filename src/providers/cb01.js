// CB01 (italiano). Su buscador está detrás de Cloudflare, pero las fichas no:
// las direcciones siguen el patrón "/titolo-año/" (películas) y
// "/serietv/titolo/" (series), así que se prueba directamente. Solo se usan
// los enlaces de MixDrop (vía StayOnline); MaxStream pasa por uprot, que
// necesita claves privadas.

import { defineProvider } from "../core/provider.js";
import { primaryDomain, siteFetch } from "../core/domains.js";
import { request, getText, log, decodeHtml, allMatches, origin } from "../core/http.js";
import { queries, slugify, titleMatches, pad2 } from "../core/tmdb.js";
import { resolveServers } from "../core/site.js";

// Dominio: el de domains.json en uso (cambia solo si el principal falla).
async function siteBase() {
  return primaryDomain("cb01");
}

// Página de CB01 o null (no existe, Cloudflare...). La primera petición
// cambia de dominio si el principal no responde.
async function tryPage(path) {
  const r = await siteFetch("cb01", path, { timeout: 7000 });
  if (!r || !r.ok || /Just a moment/i.test(r.text.slice(0, 2000))) return null;
  return { url: r.url, html: r.text };
}

function pageTitle(html) {
  return decodeHtml((html.match(/<span class="breadcrumb_last"[^>]*>([^<]+)/) || html.match(/<h1[^>]*>([^<]+)/) || [])[1] || "");
}

// Todas las direcciones posibles (título × año ±1) a la vez; gana la primera
// en orden de preferencia.
async function findMovie(ctx) {
  const tries = [];
  for (const t of queries(ctx, ["it", "original", "en"])) {
    for (const y of [ctx.year, ctx.year - 1, ctx.year + 1]) {
      const slug = `${slugify(t)}-${y}`;
      if (!tries.some((x) => x.slug === slug)) tries.push({ t, slug });
    }
  }
  const pages = await Promise.all(tries.map((x) => tryPage(`/${x.slug}/`)));
  for (let i = 0; i < tries.length; i++) {
    const page = pages[i];
    if (!page) continue;
    const title = pageTitle(page.html).replace(/\s*\[[^\]]*\]/g, "").replace(/\s*\(\d{4}\)\s*$/, "");
    if (titleMatches(title, ctx) || page.url.includes(slugify(tries[i].t))) return page;
  }
  return null;
}

async function findSeries(ctx) {
  const slugs = [];
  for (const t of queries(ctx, ["it", "original", "en"])) {
    for (const slug of [slugify(t), `${slugify(t)}-${ctx.year}`]) if (!slugs.includes(slug)) slugs.push(slug);
  }
  const pages = await Promise.all(slugs.map((s) => tryPage(`/serietv/${s}/`)));
  for (const page of pages) {
    if (!page) continue;
    const years = allMatches(page.html, /\/serietv\/category\/(\d{4})\//).map((m) => Number(m[1]));
    if (!years.length || years.some((y) => Math.abs(y - ctx.year) <= 1)) return page;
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
