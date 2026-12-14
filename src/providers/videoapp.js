// Cuevana · CineCalidad · Fanpelis. Las tres webs comparten catálogo y
// reproductor: videoapp.zip, que se abre con el ID de TMDB y lleva dentro el
// vídeo de vimeos.net. Audio latino.

import { defineProvider } from "../core/provider.js";
import { makeStream } from "../core/streams.js";
import { extract } from "../core/extractors.js";
import { log } from "../core/http.js";
import { siteBase } from "../core/domains.js";

async function run(ctx) {
  const { base } = await siteBase("videoapp");
  const url = ctx.isMovie ? `${base}/e/movie/${ctx.tmdbId}` : `${base}/e/tv/${ctx.tmdbId}/${ctx.season}/${ctx.episode}`;
  const res = await extract(url);
  if (!res) {
    log("sin vídeo en videoapp");
    return [];
  }
  return [
    makeStream(ctx, {
      lang: "es-lat",
      source: "Cuevana",
      server: res.server,
      providerId: "videoapp",
      url: res.url,
      quality: res.quality,
      format: res.format,
      headers: res.headers,
    }),
  ];
}

export const getStreams = defineProvider({ id: "videoapp", kind: "tmdb", run });
