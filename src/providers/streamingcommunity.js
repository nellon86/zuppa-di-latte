// StreamingCommunity (italiano). Busca por título, comprueba el ID de TMDB de
// la ficha (la web lo publica) y abre el reproductor VixCloud. Los títulos
// marcados "sub_ita" son versión original con subtítulos en italiano.

import { defineProvider } from "../core/provider.js";
import { siteBase as resolveSite } from "../core/domains.js";
import { getText, getJson, log } from "../core/http.js";
import { queries } from "../core/tmdb.js";
import { vixcloud } from "../core/extractors.js";
import { makeStream } from "../core/streams.js";

let version = null;

// Dominio (domains.json) y versión de Inertia, que se lee de la portada.
async function site() {
  const r = await resolveSite("streamingcommunity");
  if (version) return { base: r.base, version };
  const html = r.html || (await getText(`${r.base}/it`, { timeout: 8000 }).catch(() => ""));
  const page = html.match(/data-page="([^"]+)"/);
  try {
    version = JSON.parse(page[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&")).version;
  } catch (_) {
    version = (html.match(/&quot;version&quot;:&quot;([^&]+)&quot;/) || [])[1] || "";
  }
  return { base: r.base, version };
}

function inertia(v) {
  return { "X-Inertia": "true", "X-Inertia-Version": v, Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest" };
}

async function findTitle(ctx) {
  const { base: B, version: v } = await site();
  const type = ctx.isMovie ? "movie" : "tv";
  const seen = new Set();
  for (const q of queries(ctx, ["it", "original", "en"])) {
    const res = await getJson(`${B}/it/search?q=${encodeURIComponent(q)}`, { headers: inertia(v) }).catch(() => null);
    const list = (res && (res.data || (res.props && res.props.titles))) || [];
    const cands = list.filter((t) => t.type === type && !seen.has(t.id)).slice(0, 4);
    for (const t of cands) {
      seen.add(t.id);
      const detail = await getJson(`${B}/it/titles/${t.id}-${t.slug}`, { headers: inertia(v) }).catch(() => null);
      const title = detail && detail.props && detail.props.title;
      if (title && Number(title.tmdb_id) === ctx.tmdbId) return { title, slug: t.slug, sub: !!(t.sub_ita || title.sub_ita) };
    }
  }
  return null;
}

async function run(ctx) {
  const hit = await findTitle(ctx);
  if (!hit) {
    log("no encontrada");
    return [];
  }
  const { base: B, version: v } = await site();
  const id = hit.title.id;
  let iframePage = `${B}/it/iframe/${id}?language=it`;
  if (!ctx.isMovie) {
    const season = await getJson(`${B}/it/titles/${id}-${hit.slug}/season-${ctx.season}`, { headers: inertia(v) });
    const eps = (season && season.props && season.props.loadedSeason && season.props.loadedSeason.episodes) || [];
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
