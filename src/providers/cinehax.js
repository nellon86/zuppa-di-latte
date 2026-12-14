// CineHax: sus servidores salen de la API de MovieMaster, que funciona con el
// ID de TMDB. Cada servidor indica el idioma (LAT, ESP o SUB) y devuelve una
// lista HLS directa.

import { defineProvider } from "../core/provider.js";
import { makeStream } from "../core/streams.js";
import { getText, getJson, log } from "../core/http.js";
import { siteBase, primaryDomain } from "../core/domains.js";

// API de MovieMaster: el primero de domains.json que responde.
let API = primaryDomain("moviemaster");
const LANG = { LAT: "es-lat", ESP: "es-cast", SUB: "es-sub" };
const TRIES_PER_LANG = 2;

async function run(ctx) {
  API = (await siteBase("moviemaster")).base;
  const kind = ctx.isMovie ? "movie" : "tv";
  const embed = ctx.isMovie ? `${API}/e/movie/${ctx.tmdbId}` : `${API}/e/tv/${ctx.tmdbId}/${ctx.season}/${ctx.episode}`;
  const html = await getText(embed, {
    headers: { Referer: `${API}/`, "Sec-Fetch-Dest": "iframe", "Sec-Fetch-Mode": "navigate" },
  });
  const ui = (html.match(/window\.PM_UI\s*=\s*["']([^"']+)["']/) || [])[1];
  if (!ui) {
    log("sin PM_UI");
    return [];
  }
  const media = ctx.isMovie
    ? `tmdb=${ctx.tmdbId}&type=movie`
    : `tmdb=${ctx.tmdbId}&type=tv&season=${ctx.season}&episode=${ctx.episode}`;
  const list = await getJson(`${API}/servers?${media}&ui=${encodeURIComponent(ui)}`, { headers: { Referer: embed } });
  const servers = (list && list.servers) || [];
  // MovieMaster rechaza (403) las peticiones simultáneas: van de una en una,
  // y en cada idioma se para al primer servidor que responde.
  const out = [];
  const tried = {};
  const done = new Set();
  for (const s of servers) {
    const lang = LANG[String(s.lang || "").toUpperCase()];
    if (!lang || !s.id || done.has(lang) || (tried[lang] || 0) >= TRIES_PER_LANG) continue;
    tried[lang] = (tried[lang] || 0) + 1;
    const r = await getJson(`${API}/video?${media}&embed=${encodeURIComponent(s.id)}&noiframe=1&r=1`, {
      headers: { Referer: embed, "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors" },
    }).catch((e) => {
      log("servidor falla", lang, e && e.message);
      return null;
    });
    if (!r || !r.url) continue;
    done.add(lang);
    out.push(
      makeStream(ctx, {
        lang,
        source: "CineHax",
        server: "MovieMaster",
        providerId: "cinehax",
        url: r.url,
        quality: r.quality || "1080p",
        format: "m3u8",
        headers: { Referer: `${API}/` },
      })
    );
  }
  return out;
}

export const getStreams = defineProvider({ id: "cinehax", kind: "tmdb", run });
