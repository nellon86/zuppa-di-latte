// AnimeSaturn (italiano, SUB ITA). Comprueba el ID de AniList de la ficha y
// descifra la lista de reproducción de su reproductor (saturncdn).

import { getText, getJson, log, decodeHtml } from "../core/http.js";
import { defineProvider } from "../core/provider.js";
import { siteBase, primaryDomain } from "../core/domains.js";
import { makeStream, guessFormat } from "../core/streams.js";
import { titleScore, searchQueries } from "../core/mapping.js";

// Dominio: el primero de domains.json que responde (se fija al empezar).
let BASE = primaryDomain("animesaturn");
const HEADERS = { Referer: `${BASE}/` };

async function search(q, dub) {
  const html = await getText(`${BASE}/filter?key=${encodeURIComponent(q)}`, { headers: HEADERS });
  const out = [];
  const re = /<a href="(\/anime\/[^"]+)" class="ac[^"]*">[\s\S]*?alt="([^"]*)"/g;
  let m;
  while ((m = re.exec(html))) out.push({ href: m[1], title: decodeHtml(m[2]) });
  const seen = new Set();
  // Las fichas dobladas terminan en "-ita-XXXXX".
  const isDub = (x) => /-ita-[A-Za-z0-9]+$/.test(x.href);
  return out.filter((x) => (dub ? isDub(x) : !isDub(x)) && (seen.has(x.href) ? false : seen.add(x.href)));
}

async function findAnime(ctx, dub) {
  const queries = searchQueries(ctx);
  const lists = await Promise.all(queries.map((q) => search(q, dub).catch((e) => { log("búsqueda falla", e && e.message); return []; })));
  const seen = new Set();
  const ranked = lists
    .flat()
    .filter((r) => (seen.has(r.href) ? false : seen.add(r.href)))
    .map((r) => ({ ...r, score: titleScore(r.title.replace(/\s*\(ITA\)/i, ""), ctx) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  const pages = await Promise.all(ranked.map((r) => getText(BASE + r.href, { headers: HEADERS }).catch(() => null)));
  for (let i = 0; i < pages.length; i++) {
    const html = pages[i];
    if (!html) continue;
    const al = (html.match(/anilist\.co\/anime\/(\d+)/) || [])[1];
    const mal = (html.match(/myanimelist\.net\/anime\/(\d+)/) || [])[1];
    if (Number(al) === ctx.anilistId || (ctx.malId && Number(mal) === ctx.malId)) return ranked[i].href;
  }
  return null;
}

function xorDecode(b64, key) {
  const raw = atob(b64);
  let out = "";
  for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  return out;
}

export async function runFor(ctx, dub, providerId) {
  BASE = (await siteBase("animesaturn")).base;
  HEADERS.Referer = `${BASE}/`;
  const href = await findAnime(ctx, dub);
  if (!href) return [];
  const page = await getText(`${BASE}${href}/ep-${ctx.isMovie ? 1 : ctx.episode}`, { headers: HEADERS });
  const iframe = (page.match(/id="watch-iframe"\s+src="([^"]+)"/) || [])[1];
  if (!iframe) {
    log("sin reproductor");
    return [];
  }
  const embedUrl = decodeHtml(iframe);
  const embedOrigin = (embedUrl.match(/^(https?:\/\/[^/]+)/) || [])[1];
  const embed = await getText(embedUrl, { headers: HEADERS });
  const e = embed.match(/window\.__E=\{i:(\d+),k:"([0-9a-f]+)",e:(\d+)\}/);
  if (!e) {
    log("sin datos del reproductor");
    return [];
  }
  const [, id, key, exp] = e;
  const pl = await getJson(`${embedOrigin}/embed/${id}/playlist?token=${encodeURIComponent(key)}&expires=${exp}`, {
    headers: { Referer: embedUrl },
  });
  const src = pl && pl.d ? xorDecode(pl.d, key) : null;
  if (!src || !/^https?:/.test(src)) {
    log("sin enlace", src);
    return [];
  }
  return [
    makeStream(ctx, {
      lang: dub ? "it-dub" : "it-sub",
      source: "AnimeSaturn",
      providerId,
      url: src,
      quality: "1080p",
      format: guessFormat(src),
      headers: { Referer: `${embedOrigin}/`, Origin: embedOrigin },
    }),
  ];
}

// SUB ITA y doblaje ITA a la vez: cada ficha da su propio enlace.
export const getStreams = defineProvider({
  id: "animesaturn",
  run: async (ctx) => (await Promise.all([runFor(ctx, false, "animesaturn"), runFor(ctx, true, "animesaturn").catch(() => [])])).flat(),
});
