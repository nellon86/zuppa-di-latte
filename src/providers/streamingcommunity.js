// StreamingCommunity (italiano). Busca por título, comprueba el ID de TMDB de
// la ficha (la web lo publica) y abre el reproductor VixCloud. Los títulos
// marcados "sub_ita" son versión original con subtítulos en italiano.

import { defineProvider } from "../core/provider.js";
import { primaryDomain, siteText } from "../core/domains.js";
import { getText, log, decodeHtml } from "../core/http.js";
import { queries } from "../core/tmdb.js";
import { vixcloud } from "../core/extractors.js";
import { makeStream } from "../core/streams.js";
import { findFirst } from "../core/site.js";

// Las páginas llevan sus datos en data-page (Inertia): se leen del HTML, sin
// pedir antes la versión de la web.
async function dataPage(path) {
  const html = await siteText("streamingcommunity", path, { headers: { Referer: `${primaryDomain("streamingcommunity")}/` } });
  const m = html.match(/data-page="([^"]+)"/);
  if (!m) return null;
  try {
    return JSON.parse(decodeHtml(m[1])).props || null;
  } catch (_) {
    return null;
  }
}

async function findTitle(ctx) {
  const type = ctx.isMovie ? "movie" : "tv";
  return findFirst(
    queries(ctx, ["it", "original", "en"]),
    async (q) => {
      const props = await dataPage(`/it/search?q=${encodeURIComponent(q)}`);
      return ((props && props.titles) || []).filter((t) => t.type === type).slice(0, 4).map((t) => Object.assign({ href: `/it/titles/${t.id}-${t.slug}` }, t));
    },
    async (t) => {
      const props = await dataPage(t.href);
      const title = props && props.title;
      return title && Number(title.tmdb_id) === ctx.tmdbId ? { title, slug: t.slug, sub: !!(t.sub_ita || title.sub_ita) } : null;
    },
    { maxCandidates: 8 }
  );
}

async function run(ctx) {
  const hit = await findTitle(ctx);
  if (!hit) {
    log("no encontrada");
    return [];
  }
  const B = primaryDomain("streamingcommunity");
  const id = hit.title.id;
  let iframePage = `${B}/it/iframe/${id}?language=it`;
  if (!ctx.isMovie) {
    const season = await dataPage(`/it/titles/${id}-${hit.slug}/season-${ctx.season}`);
    const eps = (season && season.loadedSeason && season.loadedSeason.episodes) || [];
    const ep = eps.find((e) => Number(e.number) === ctx.episode);
    if (!ep) {
      log("episodio no encontrado", ctx.season, ctx.episode);
      return [];
    }
    iframePage = `${B}/it/iframe/${id}?episode_id=${ep.id}&next_episode=1&language=it`;
  }
  const html = await getText(iframePage, { headers: { Referer: `${B}/` } });
  const src = (html.match(/<iframe[^>]+src="([^"]+)"/i) || [])[1];
  if (!src) {
    log("sin iframe");
    return [];
  }
  const res = await vixcloud(src.replace(/&amp;/g, "&"), iframePage);
  if (!res) return [];
  return [
    makeStream(ctx, {
      lang: hit.sub ? "it-sub" : "it-dub",
      source: "StreamingCommunity",
      server: "VixCloud",
      providerId: "streamingcommunity",
      display: ctx.title.it || ctx.title.original || ctx.display,
      url: res.url,
      quality: res.quality,
      format: "m3u8",
      headers: res.headers,
    }),
  ];
}

export const getStreams = defineProvider({ id: "streamingcommunity", kind: "tmdb", run });
