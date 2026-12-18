// PoseidonHD2: las fichas llevan el ID de TMDB en la dirección
// (/pelicula/<tmdb>/<slug>), así que se busca por título y se elige la que
// tiene exactamente ese ID. Los datos van en __NEXT_DATA__ con los servidores
// separados por idioma (latino, spanish, english).

import { defineProvider } from "../core/provider.js";
import { siteBase, primaryDomain, siteText } from "../core/domains.js";
import { getText, log, decodeHtml, settle } from "../core/http.js";
import { queries } from "../core/tmdb.js";
import { resolveServers } from "../core/site.js";

// Dominio: el primero de domains.json que responde (se fija al empezar).
let BASE = primaryDomain("poseidonhd2");
const HEADERS = { Referer: `${BASE}/` };
const LANG = { latino: "es-lat", spanish: "es-cast", english: "es-sub" };

function nextData(html) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  try {
    return m ? JSON.parse(m[1]).props.pageProps : null;
  } catch (_) {
    return null;
  }
}

async function findPath(ctx) {
  const kind = ctx.isMovie ? "pelicula" : "serie";
  const re = new RegExp(`href="(/${kind}/${ctx.tmdbId}/[^"]+)"`);
  const pages = await Promise.all(
    queries(ctx, ["es", "original", "en"]).map((q) => siteText("poseidonhd2", `/search?q=${encodeURIComponent(q)}`, { headers: HEADERS }))
  );
  for (const html of pages) {
    const m = html.match(re);
    if (m) return decodeHtml(m[1]);
  }
  return null;
}

// La página del reproductor (player.php) lleva el enlace real en un iframe o
// en "var url = ...".
async function unwrap(url) {
  const html = await getText(url, { headers: HEADERS, timeout: 6000 });
  const m = html.match(/<iframe[^>]+src=["'](https?:[^"']+)["']/i) || html.match(/var url\s*=\s*['"](https?:\/\/[^'"]+)['"]/);
  return m ? decodeHtml(m[1]) : null;
}

async function run(ctx) {
  BASE = (await siteBase("poseidonhd2")).base;
  HEADERS.Referer = `${BASE}/`;
  const path = await findPath(ctx);
  if (!path) {
    log("no encontrada");
    return [];
  }
  const page = ctx.isMovie ? `${BASE}${path}` : `${BASE}${path}/temporada/${ctx.season}/episodio/${ctx.episode}`;
  const props = nextData(await getText(page, { headers: HEADERS }));
  const node = props && (ctx.isMovie ? props.thisMovie : props.episode || props.thisEpisode);
  const videos = (node && node.videos) || {};
  const jobs = [];
  for (const key of Object.keys(videos)) {
    const lang = LANG[key];
    if (!lang || !Array.isArray(videos[key])) continue;
    for (const v of videos[key].slice(0, 2)) if (v && v.result) jobs.push({ lang, player: v.result });
  }
  const urls = await settle(jobs.map((j) => (/player\.php|poseidon/i.test(j.player) ? unwrap(j.player) : j.player)));
  const list = jobs.map((j, i) => ({ lang: j.lang, url: urls[i] })).filter((x) => x.url);
  return resolveServers(ctx, list, { source: "PoseidonHD2", providerId: "poseidonhd2", referer: `${BASE}/`, perLang: 2 });
}

export const getStreams = defineProvider({ id: "poseidonhd2", kind: "tmdb", run });
