// AnimeWorld (italiano, SUB ITA). Comprueba el ID de AniList de la ficha y
// descarta las fichas dobladas "(ITA)". El vídeo es un MP4 directo.

import { getText, getJson, log, decodeHtml } from "../core/http.js";
import { defineProvider } from "../core/provider.js";
import { siteBase, primaryDomain } from "../core/domains.js";
import { makeStream, guessFormat } from "../core/streams.js";
import { titleScore, searchQueries } from "../core/mapping.js";

// Dominio: el primero de domains.json que responde (se fija al empezar).
let BASE = primaryDomain("animeworld");
const HEADERS = { Referer: `${BASE}/` };

async function search(q, dub) {
  const html = await getText(`${BASE}/search?keyword=${encodeURIComponent(q)}`, { headers: HEADERS });
  const out = [];
  const re = /<a href="(\/play\/[^"]+)"[^>]*data-jtitle="([^"]*)"[^>]*class="name">([^<]*)<\/a>/g;
  let m;
  while ((m = re.exec(html))) out.push({ href: m[1], jtitle: decodeHtml(m[2]), title: decodeHtml(m[3]) });
  if (!out.length) {
    const re2 = /<a[^>]+class="name"[^>]*>[^<]*<\/a>/g;
    let a;
    while ((a = re2.exec(html))) {
      const tag = a[0];
      const href = (tag.match(/href="([^"]+)"/) || [])[1];
      if (href) out.push({ href, jtitle: decodeHtml((tag.match(/data-jtitle="([^"]*)"/) || [])[1] || ""), title: decodeHtml(tag.replace(/<[^>]+>/g, "")) });
    }
  }
  // Las fichas dobladas llevan "(ITA)" en el título y "-ita." en la dirección.
  const isDub = (x) => /\(ITA\)/i.test(x.title) || /\(ITA\)/i.test(x.jtitle) || /-ita\./i.test(x.href);
  return out.filter((x) => (dub ? isDub(x) : !isDub(x)));
}

async function findPage(ctx, dub) {
  const queries = searchQueries(ctx);
  const lists = await Promise.all(queries.map((q) => search(q, dub).catch((e) => { log("búsqueda falla", e && e.message); return []; })));
  const seen = new Set();
  const ranked = lists
    .flat()
    .filter((r) => (seen.has(r.href) ? false : seen.add(r.href)))
    .map((r) => ({
      ...r,
      score: Math.max(titleScore(r.title.replace(/\s*\(ITA\)/i, ""), ctx), titleScore(r.jtitle.replace(/\s*\(ITA\)/i, ""), ctx)),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  // Abre las fichas candidatas en paralelo y se queda con la del ID correcto.
  const pages = await Promise.all(ranked.map((r) => getText(BASE + r.href, { headers: HEADERS }).catch(() => null)));
  for (const html of pages) {
    if (!html) continue;
    const al = (html.match(/anilist\.co\/anime\/(\d+)/) || [])[1];
    const mal = (html.match(/myanimelist\.net\/anime\/(\d+)/) || [])[1];
    if (Number(al) === ctx.anilistId || (ctx.malId && Number(mal) === ctx.malId)) return html;
  }
  return null;
}

export async function runFor(ctx, dub, providerId) {
  BASE = (await siteBase("animeworld")).base;
  HEADERS.Referer = `${BASE}/`;
  const html = await findPage(ctx, dub);
  if (!html) return [];
  const ep = ctx.isMovie ? 1 : ctx.episode;
  const re = new RegExp(`data-episode-num="${ep}"[^>]*?data-id="([^"]+)"|data-id="([^"]+)"[^>]*?data-episode-num="${ep}"`);
  let m = html.match(re);
  let id = m && (m[1] || m[2]);
  if (!id) {
    // Las etiquetas pueden tener el orden de atributos distinto.
    const tags = html.match(/<a[^>]+data-episode-num="[^"]+"[^>]*>/g) || [];
    const tag = tags.find((t) => new RegExp(`data-episode-num="${ep}"`).test(t));
    id = tag && (tag.match(/data-id="([^"]+)"/) || [])[1];
  }
  if (!id) {
    log("episodio no encontrado", ep);
    return [];
  }
  const info = await getJson(`${BASE}/api/episode/info?id=${id}&alt=0`, { headers: HEADERS });
  const url = info && info.grabber;
  if (!url || !/^https?:/.test(url)) return [];
  return [
    makeStream(ctx, {
      lang: dub ? "it-dub" : "it-sub",
      source: "AnimeWorld",
      providerId,
      url,
      quality: /1080/.test(url) ? "1080p" : "720p",
      format: guessFormat(url),
      headers: HEADERS,
    }),
  ];
}

// SUB ITA y doblaje ITA a la vez: cada ficha da su propio enlace.
export const getStreams = defineProvider({
  id: "animeworld",
  run: async (ctx) => (await Promise.all([runFor(ctx, false, "animeworld"), runFor(ctx, true, "animeworld").catch(() => [])])).flat(),
});
