// AnimeUnity (anime en italiano). La búsqueda devuelve el ID de AniList de
// cada ficha, así que la coincidencia es exacta. Cada episodio trae el vídeo
// doblado ("ita") y el original con subtítulos ("jpn" = SUB ITA); los dos se
// reproducen con VixCloud.

import { defineProvider } from "../core/provider.js";
import { primaryDomain, siteText } from "../core/domains.js";
import { getJson, getText, request, log, origin, settle, decodeHtml } from "../core/http.js";
import { searchQueries } from "../core/mapping.js";
import { vixcloud } from "../core/extractors.js";
import { makeStream } from "../core/streams.js";

// Dominio: el de domains.json en uso (cambia solo si el principal falla).
async function siteBase() {
  return primaryDomain("animeunity");
}

async function findAnime(ctx) {
  const lists = await Promise.all(
    searchQueries(ctx).map(async (q) => {
      const text = await siteText("animeunity", `/api/archive?query=${encodeURIComponent(q)}&page=1`, { headers: { Referer: `${primaryDomain("animeunity")}/` } });
      try {
        return JSON.parse(text).data || [];
      } catch (_) {
        return [];
      }
    })
  );
  for (const list of lists) {
    const hit = list.find((a) => Number(a.anilist_id) === ctx.anilistId || (ctx.malId && Number(a.mal_id) === ctx.malId));
    if (hit) return hit;
  }
  return null;
}

async function embedFor(B, anime, videoId) {
  const html = await getText(`${B}/anime/${anime.id}-${anime.slug}/${videoId}`, { headers: { Referer: `${B}/` } });
  const page = html.match(/id="app"[^>]*data-page="([^"]+)"/);
  if (!page) return null;
  try {
    const props = JSON.parse(decodeHtml(page[1])).props || {};
    return props.embedUrl || null;
  } catch (_) {
    return null;
  }
}

async function run(ctx) {
  const anime = await findAnime(ctx);
  if (!anime) {
    log("no encontrado");
    return [];
  }
  const B = await siteBase();
  const ep = ctx.isMovie ? 1 : ctx.episode;
  const start = Math.floor((ep - 1) / 120) * 120 + 1;
  const list = await getJson(`${B}/api/anime/${anime.id}/episodes?start=${start}`, { headers: { Referer: `${B}/` } });
  const episode = ((list && list.episodes) || []).find((e) => Number(String(e.number).split("-")[0]) === ep);
  if (!episode) {
    log("episodio no encontrado", ep);
    return [];
  }
  const videos = (episode.videos || []).filter((v) => !v.is_hidden && /^(ita|jpn)$/.test(v.language));
  const embeds = await settle(videos.map((v) => embedFor(B, anime, v.id)));
  const players = await settle(embeds.map((u) => (u ? vixcloud(u, `${B}/`) : null)));
  return players
    .map((r, i) =>
      r
        ? makeStream(ctx, {
            lang: videos[i].language === "ita" ? "it-dub" : "it-sub",
            source: "AnimeUnity",
            server: "VixCloud",
            providerId: "animeunity",
            url: r.url,
            quality: r.quality,
            format: "m3u8",
            headers: r.headers,
          })
        : null
    )
    .filter(Boolean);
}

export const getStreams = defineProvider({ id: "animeunity", run });
