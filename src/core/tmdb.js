// Datos de TMDB para películas y series: títulos (español, italiano, original,
// inglés), año e ID de IMDb. Los scrapers los usan para encontrar la ficha en
// cada web o para ir directos por ID.

import { tryJson, log } from "./http.js";

const TMDB = "https://api.themoviedb.org/3";
const FALLBACK_TMDB_KEY = "439c478a771f35c05022f9feabcca01c";

function tmdbKey() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.TMDB_API_KEY) return globalThis.TMDB_API_KEY;
  } catch (_) {}
  return FALLBACK_TMDB_KEY;
}

export function tmdb(path) {
  const sep = path.includes("?") ? "&" : "?";
  return tryJson(`${TMDB}${path}${sep}api_key=${tmdbKey()}`, { timeout: 6000 });
}

function pickTranslation(data, iso) {
  const list = (data && data.translations && data.translations.translations) || [];
  const t = list.find((x) => x.iso_639_1 === iso && (x.data.title || x.data.name));
  return t ? t.data.title || t.data.name : "";
}

// Nuvio envía un ID de TMDB (a veces "tmdb:123") o uno de IMDb ("tt123").
export async function resolveTitle(rawId, mediaType, season, episode) {
  const isMovie = mediaType === "movie";
  let id = String(rawId || "").trim().replace(/^tmdb:/, "");
  if (/^tt\d+/.test(id)) {
    const found = await tmdb(`/find/${id.split(":")[0]}?external_source=imdb_id`);
    const hit = found && ((isMovie ? found.movie_results : found.tv_results) || [])[0];
    if (!hit) return null;
    id = String(hit.id);
  }
  if (!/^\d+$/.test(id)) return null;
  const kind = isMovie ? "movie" : "tv";
  const data = await tmdb(`/${kind}/${id}?language=es-ES&append_to_response=external_ids,translations,alternative_titles`);
  if (!data || !data.id) return null;
  const es = data.title || data.name || "";
  const original = data.original_title || data.original_name || "";
  const it = pickTranslation(data, "it") || "";
  const en = pickTranslation(data, "en") || "";
  const date = data.release_date || data.first_air_date || "";
  const alt = ((data.alternative_titles && (data.alternative_titles.titles || data.alternative_titles.results)) || [])
    .filter((t) => ["ES", "MX", "AR", "IT", "US", "GB"].includes(t.iso_3166_1))
    .map((t) => t.title);
  const ctx = {
    tmdbId: Number(id),
    imdbId: (data.external_ids && data.external_ids.imdb_id) || data.imdb_id || "",
    isMovie,
    season: isMovie ? undefined : Number(season) || 1,
    episode: isMovie ? undefined : Number(episode) || 1,
    year: Number(date.slice(0, 4)) || 0,
    title: { es, it, en, original },
    titles: uniq([es, it, original, en].concat(alt)),
    posterPath: data.poster_path || "",
    // Episodios por temporada (para webs que numeran los capítulos seguidos).
    seasonCounts: ((data.seasons || []).filter((x) => x.season_number > 0)).map((x) => [x.season_number, x.episode_count]),
    originalLanguage: data.original_language || "",
    display: es || original,
  };
  log(`tmdb ${ctx.tmdbId} ${ctx.imdbId} "${es}" / "${it}" / "${original}" (${ctx.year})`);
  return ctx;
}

function uniq(list) {
  const seen = new Set();
  return list.filter((t) => {
    const k = norm(t);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Normaliza un título para comparar: sin acentos, signos ni mayúsculas.
export function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&amp;/g, "&")
    .replace(/[‘’´`']/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Slug tipo WordPress: "Él & yo: 2" -> "el-yo-2".
export function slugify(s) {
  return norm(s).replace(/ and /g, " ").trim().replace(/\s+/g, "-");
}

// ¿Coincide el título de la web con alguno de TMDB? Quita el año entre
// paréntesis y sufijos habituales antes de comparar.
export function titleMatches(candidate, ctx) {
  const c = norm(String(candidate || "").replace(/\((?:19|20)\d\d\)\s*$/, "").replace(/\[[^\]]*\]/g, ""));
  if (!c) return false;
  return ctx.titles.some((t) => norm(t) === c);
}

// Años: una película puede salir con un año de diferencia según el país.
export function yearMatches(y, ctx, tolerance = 1) {
  const n = Number(y);
  if (!n || !ctx.year) return true;
  return Math.abs(n - ctx.year) <= tolerance;
}

// Consultas de búsqueda: español, italiano u original según la web.
export function queries(ctx, order = ["es", "original"]) {
  const out = [];
  for (const k of order) {
    const t = ctx.title[k];
    if (t && !out.some((x) => norm(x) === norm(t))) out.push(t);
  }
  return out;
}

// Número de episodio contando desde el principio de la serie.
export function absoluteEpisode(ctx) {
  if (ctx.isMovie) return 1;
  let n = 0;
  for (const [s, count] of ctx.seasonCounts || []) if (s < ctx.season) n += count || 0;
  return n + ctx.episode;
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}
