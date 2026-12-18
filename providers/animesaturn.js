// Generado desde src/ con tools/build.mjs. No editar a mano.

var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/providers/animesaturn.js
var animesaturn_exports = {};
__export(animesaturn_exports, {
  getStreams: () => getStreams,
  runFor: () => runFor
});
module.exports = __toCommonJS(animesaturn_exports);

// src/core/http.js
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var HAS_TIMERS = typeof setTimeout === "function";
function withTimeout(promise, ms, label) {
  if (!HAS_TIMERS) return Promise.resolve(promise);
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout " + (label || ""))), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
var deadline = 0;
var budgetStart = 0;
var requestCount = 0;
var deadHosts = /* @__PURE__ */ new Set();
function startBudget(ms) {
  budgetStart = Date.now();
  deadline = HAS_TIMERS ? 0 : budgetStart + ms;
  requestCount = 0;
  deadHosts.clear();
}
function requestsSoFar() {
  return requestCount;
}
async function request(url, opts = {}) {
  const host = origin(url);
  if (!HAS_TIMERS) {
    if (deadline && Date.now() > deadline) throw new Error("sin tiempo " + host);
    if (deadHosts.has(host)) throw new Error("no conecta " + host);
  }
  requestCount++;
  const headers = Object.assign({ "User-Agent": UA }, opts.headers || {});
  const init = { method: opts.method || "GET", headers };
  if (opts.body !== void 0) init.body = opts.body;
  if (opts.redirect) init.redirect = opts.redirect;
  const res = await withTimeout(fetch(url, init), opts.timeout || 8e3, url);
  if (!HAS_TIMERS && res && res.status === 0) deadHosts.add(host);
  return res;
}
async function getText(url, opts = {}) {
  const res = await request(url, opts);
  if (!res.ok && !opts.allowError) throw new Error("HTTP " + res.status + (res.statusText ? " " + res.statusText : "") + " " + url);
  return res.text();
}
async function getJson(url, opts = {}) {
  const text = await getText(url, opts);
  return JSON.parse(text);
}
async function tryJson(url, opts = {}) {
  try {
    return await getJson(url, opts);
  } catch (e) {
    log("tryJson", url, e && e.message);
    return null;
  }
}
var logPrefix = "[zuppa]";
function setLogPrefix(p) {
  logPrefix = p;
}
var captureBuf = null;
function startCapture() {
  captureBuf = [];
}
function stopCapture() {
  const b = captureBuf || [];
  captureBuf = null;
  return b;
}
function log(...args) {
  if (captureBuf) captureBuf.push(args.map((a) => String(a)).join(" "));
  try {
    console.log(logPrefix, ...args);
  } catch (_) {
  }
}
function origin(url) {
  const m = String(url).match(/^(https?:\/\/[^/]+)/i);
  return m ? m[1] : "";
}
function decodeHtml(s) {
  return String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x27;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

// src/core/mapping.js
var TMDB = "https://api.themoviedb.org/3";
var FALLBACK_TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
function tmdbKey() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.TMDB_API_KEY) return globalThis.TMDB_API_KEY;
  } catch (_) {
  }
  return FALLBACK_TMDB_KEY;
}
function tmdb(path) {
  const sep = path.includes("?") ? "&" : "?";
  return tryJson(`${TMDB}${path}${sep}api_key=${tmdbKey()}`, { timeout: 6e3 });
}
function dayDiff(a, b) {
  if (!a || !b) return 99;
  const da = Date.parse(String(a).slice(0, 10) + "T00:00:00Z");
  const db = Date.parse(String(b).slice(0, 10) + "T00:00:00Z");
  if (isNaN(da) || isNaN(db)) return 99;
  return Math.abs(da - db) / 864e5;
}
async function aniZip(param, value) {
  return tryJson(`https://api.ani.zip/mappings?${param}=${encodeURIComponent(value)}`, { timeout: 6e3 });
}
async function anilistBatch(ids) {
  const list = (ids || []).map(Number).filter(Boolean);
  if (!list.length) return {};
  const query = "query($ids:[Int]){Page(perPage:25){media(id_in:$ids,type:ANIME){id idMal format episodes seasonYear title{romaji english native} synonyms}}}";
  try {
    const res = await getJson("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables: { ids: list } }),
      timeout: 6e3
    });
    const out = {};
    for (const m of res && res.data && res.data.Page && res.data.Page.media || []) out[m.id] = m;
    return out;
  } catch (e) {
    log("anilist", e && e.message);
    return {};
  }
}
async function anilistSearch(search2, format) {
  const query = "query($s:String){Page(perPage:8){media(search:$s,type:ANIME){id idMal format episodes seasonYear title{romaji english native} synonyms}}}";
  try {
    const res = await getJson("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables: { s: search2 } }),
      timeout: 6e3
    });
    const list = res && res.data && res.data.Page && res.data.Page.media || [];
    if (format === "movie") {
      const movies = list.filter((m) => m.format === "MOVIE");
      if (movies.length) return movies;
    }
    return list;
  } catch (e) {
    log("anilist search", e && e.message);
    return [];
  }
}
function numericEpisodes(zip) {
  if (!zip || !zip.episodes) return [];
  return Object.keys(zip.episodes).filter((k) => /^\d+$/.test(k)).map((k) => Object.assign({ key: Number(k) }, zip.episodes[k])).sort((a, b) => a.key - b.key);
}
function uniq(list) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const v of list) {
    const s = v && String(v).trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
}
function absoluteOf(zip, episode) {
  const e = zip && zip.episodes && zip.episodes[String(episode)];
  const abs = e && Number(e.absoluteEpisodeNumber);
  return abs > 0 ? abs : Number(episode) || 1;
}
function buildContext(anilistId, malId, episode, zip, extra, mediaMap) {
  const media = mediaMap && mediaMap[anilistId] || null;
  const z = zip && zip.titles || {};
  const romaji = media && media.title && media.title.romaji || z["x-jat"] || "";
  const english = media && media.title && media.title.english || z.en || "";
  const titles = uniq([
    romaji,
    english,
    ...media && media.synonyms ? media.synonyms : [],
    z["x-jat"],
    z.en,
    z.es,
    z["es-419"],
    z.it,
    extra.tmdbTitle,
    extra.tmdbOriginal
  ]).filter((t) => !/[぀-ヿ一-鿿가-힯]/.test(t));
  return {
    anilistId: Number(anilistId),
    malId: malId ? Number(malId) : media && media.idMal || zip && zip.mappings && zip.mappings.mal_id || null,
    episode: Number(episode) || 1,
    absoluteEpisode: absoluteOf(zip, episode),
    isMovie: !!extra.isMovie,
    format: media && media.format || null,
    episodeCount: media && media.episodes || null,
    synonyms: media && media.synonyms || [],
    year: media && media.seasonYear || extra.year || null,
    romaji,
    english,
    native: media && media.title && media.title.native || z.ja || "",
    titles,
    titleEs: z.es || z["es-419"] || "",
    titleEsLat: z["es-419"] || "",
    titleIt: z.it || "",
    display: extra.tmdbTitle || english || romaji,
    season: extra.season,
    tmdbEpisode: extra.tmdbEpisode
  };
}
function parseSpecialId(raw) {
  const s = String(raw || "").trim();
  let m = s.match(/^(kitsu|mal|anilist):(\d+)(?::(\d+))?(?::(\d+))?$/i);
  if (m) {
    const ep = m[4] ? Number(m[4]) : m[3] ? Number(m[3]) : null;
    return { kind: m[1].toLowerCase(), id: m[2], episode: ep };
  }
  return null;
}
async function resolveAnime(rawId, mediaType, season, episode, opts = {}) {
  const wantTitles = opts.titles !== false;
  const isMovie = mediaType === "movie";
  const special = parseSpecialId(rawId);
  if (special) {
    const param = { kitsu: "kitsu_id", mal: "mal_id", anilist: "anilist_id" }[special.kind];
    const zip = await aniZip(param, special.id);
    const al = zip && zip.mappings && zip.mappings.anilist_id;
    if (!al) return null;
    const media2 = wantTitles ? await anilistBatch([al]) : {};
    return buildContext(al, zip.mappings.mal_id, isMovie ? 1 : special.episode || episode || 1, zip, { isMovie, season }, media2);
  }
  let tmdbId = String(rawId || "").trim();
  if (/^tt\d+$/i.test(tmdbId)) {
    const found = await tmdb(`/find/${tmdbId}?external_source=imdb_id`);
    const hit = found && ((isMovie ? found.movie_results : found.tv_results) || [])[0];
    if (!hit) return null;
    tmdbId = String(hit.id);
  }
  tmdbId = tmdbId.replace(/^tmdb:/, "");
  if (!/^\d+$/.test(tmdbId)) return null;
  const S = Number(season) || 1;
  const E = Number(episode) || 1;
  const fast = !HAS_TIMERS;
  const armReq = () => tryJson(`https://arm.haglund.dev/api/v2/themoviedb?id=${tmdbId}`, { timeout: 6e3 });
  const [details, seasonData, armFirst] = await Promise.all([
    tmdb(`/${isMovie ? "movie" : "tv"}/${tmdbId}`),
    isMovie ? Promise.resolve(null) : tmdb(`/tv/${tmdbId}/season/${S}`),
    fast ? Promise.resolve(void 0) : armReq()
  ]);
  if (!details) return null;
  const tmdbTitle = details.name || details.title || "";
  const tmdbOriginal = details.original_name || details.original_title || "";
  const year = Number(String(details.first_air_date || details.release_date || "").slice(0, 4)) || null;
  const isAnimation = (details.genres || []).some((g) => g.id === 16);
  const isAsian = ["ja", "zh", "ko"].includes(details.original_language);
  if (!isAnimation || !isAsian) {
    log("no parece anime:", tmdbTitle);
    return null;
  }
  if (fast) {
    const zipHit = await aniZip("themoviedb_id", tmdbId);
    const zm = zipHit && zipHit.mappings;
    if (zm && zm.anilist_id) {
      let ep = null;
      if (isMovie) ep = 1;
      else {
        const target = seasonData && Array.isArray(seasonData.episodes) && seasonData.episodes.find((e) => e.episode_number === E);
        if (target && target.air_date) {
          const idx = seasonData.episodes.filter((e) => e.air_date === target.air_date && e.episode_number < E).length;
          const sameDay = numericEpisodes(zipHit).filter((e) => dayDiff(e.airDate || e.airdate, target.air_date) <= 1);
          if (sameDay.length) ep = sameDay[Math.min(idx, sameDay.length - 1)].key;
        }
      }
      if (ep !== null) {
        log("camino corto ani.zip");
        const media2 = wantTitles ? await anilistBatch([zm.anilist_id]) : {};
        const extra2 = { isMovie, tmdbTitle, tmdbOriginal, year, season: S, tmdbEpisode: isMovie ? void 0 : E };
        return buildContext(zm.anilist_id, zm.mal_id, ep, zipHit, extra2, media2);
      }
    }
  }
  const armRaw = armFirst === void 0 ? await armReq() : armFirst;
  let candidates = (armRaw || []).filter((e) => e && e.anilist);
  if (isMovie) {
    let pick = candidates[0];
    let found = [];
    if (!pick) {
      const zipHit = await aniZip("themoviedb_id", tmdbId);
      const zm = zipHit && zipHit.mappings;
      if (zm && zm.anilist_id) pick = { anilist: zm.anilist_id, myanimelist: zm.mal_id };
    }
    if (!pick) {
      found = await anilistSearch(tmdbOriginal || tmdbTitle, "movie");
      if (!found.length && tmdbTitle !== tmdbOriginal) found = await anilistSearch(tmdbTitle, "movie");
      const byYear = found.find((m) => !year || !m.seasonYear || Math.abs(m.seasonYear - year) <= 1) || found[0];
      if (!byYear) return null;
      pick = { anilist: byYear.id, myanimelist: byYear.idMal };
    }
    const [zip, media2] = await Promise.all([
      aniZip("anilist_id", pick.anilist),
      wantTitles ? anilistBatch([pick.anilist]) : Promise.resolve({})
    ]);
    return buildContext(pick.anilist, pick.myanimelist, 1, zip, { isMovie, tmdbTitle, tmdbOriginal, year }, media2);
  }
  let airDate = null;
  let dayIndex = 0;
  if (seasonData && Array.isArray(seasonData.episodes)) {
    const target = seasonData.episodes.find((e) => e.episode_number === E);
    if (target && target.air_date) {
      airDate = target.air_date;
      dayIndex = seasonData.episodes.filter((e) => e.air_date === airDate && e.episode_number < E).length;
    }
  }
  if (!candidates.length) {
    const [zipHit, byOriginal, byTitle] = await Promise.all([
      aniZip("themoviedb_id", tmdbId),
      anilistSearch(tmdbOriginal || tmdbTitle, "tv"),
      tmdbTitle && tmdbTitle !== tmdbOriginal ? anilistSearch(tmdbTitle, "tv") : Promise.resolve([])
    ]);
    const seen = /* @__PURE__ */ new Set();
    const zm = zipHit && zipHit.mappings;
    const list = [];
    if (zm && zm.anilist_id) list.push({ anilist: zm.anilist_id, myanimelist: zm.mal_id });
    for (const m of [...byOriginal.slice(0, 3), ...byTitle.slice(0, 3)]) list.push({ anilist: m.id, myanimelist: m.idMal });
    candidates = list.filter((c) => c.anilist && !seen.has(c.anilist) && seen.add(c.anilist));
    log("sin ARM:", candidates.map((c) => c.anilist).join(",") || "ninguno");
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => (a["thetvdb-season"] === S ? 0 : 1) - (b["thetvdb-season"] === S ? 0 : 1));
  candidates = candidates.slice(0, 6);
  const [zips, media] = await Promise.all([
    Promise.all(candidates.map((c) => aniZip("anilist_id", c.anilist))),
    wantTitles ? anilistBatch(candidates.map((c) => c.anilist)) : Promise.resolve({})
  ]);
  const extra = { isMovie, tmdbTitle, tmdbOriginal, year, season: S, tmdbEpisode: E };
  const ctx = (i, ep) => buildContext(candidates[i].anilist, candidates[i].myanimelist, ep, zips[i], extra, media);
  if (airDate) {
    for (let i = 0; i < candidates.length; i++) {
      const sameDay = numericEpisodes(zips[i]).filter((e) => dayDiff(e.airDate || e.airdate, airDate) <= 1);
      if (sameDay.length) return ctx(i, sameDay[Math.min(dayIndex, sameDay.length - 1)].key);
    }
  }
  for (let i = 0; i < candidates.length; i++) {
    const hit = numericEpisodes(zips[i]).find((e) => e.seasonNumber === S && e.episodeNumber === E);
    if (hit) return ctx(i, hit.key);
  }
  if (S === 1) {
    for (let i = 0; i < candidates.length; i++) {
      const hit = numericEpisodes(zips[i]).find((e) => e.absoluteEpisodeNumber === E);
      if (hit) return ctx(i, hit.key);
    }
  }
  const bySeason = candidates.find((c) => c["thetvdb-season"] === S) || candidates[0];
  return ctx(candidates.indexOf(bySeason), E);
}
function norm(s) {
  return String(s || "").toLowerCase().replace(/×/g, " x ").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\b(the|tv|season|part|cour)\b/g, " ").replace(/\s+/g, " ").trim();
}
function titleScore(siteTitle, ctx) {
  const t = norm(siteTitle);
  if (!t) return 0;
  let best = 0;
  for (const c of ctx.titles) {
    const n = norm(c);
    if (!n) continue;
    if (n === t) return 2;
    if (t.length > 4 && n.length > 4 && (t.startsWith(n) || n.startsWith(t))) {
      const diff = Math.abs(t.length - n.length);
      if (diff <= 3) best = Math.max(best, 1);
    }
  }
  return best;
}
function cleanQuery(q) {
  return String(q || "").replace(/×/g, " x ").replace(/['’]/g, "").replace(/[^0-9A-Za-z\u00C0-\u024F]+/g, " ").replace(/\s+/g, " ").trim();
}
function searchQueries(ctx, max = 3) {
  const out = [];
  const add = (t) => {
    const q = cleanQuery(t);
    if (q && !out.some((x) => x.toLowerCase() === q.toLowerCase())) out.push(q);
  };
  add(ctx.romaji);
  add(ctx.english);
  const base = cleanQuery(ctx.romaji || ctx.english).replace(/\b(season|part|cour)\s*\d+\b|\b\d+(st|nd|rd|th)\s+season\b/gi, "").replace(/\s+/g, " ").trim();
  if (base.length >= 3) add(base);
  return out.slice(0, max);
}

// src/core/tmdb.js
var TMDB2 = "https://api.themoviedb.org/3";
var FALLBACK_TMDB_KEY2 = "439c478a771f35c05022f9feabcca01c";
function tmdbKey2() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.TMDB_API_KEY) return globalThis.TMDB_API_KEY;
  } catch (_) {
  }
  return FALLBACK_TMDB_KEY2;
}
function tmdb2(path) {
  const sep = path.includes("?") ? "&" : "?";
  return tryJson(`${TMDB2}${path}${sep}api_key=${tmdbKey2()}`, { timeout: 6e3 });
}
function pickTranslation(data, iso) {
  const list = data && data.translations && data.translations.translations || [];
  const t = list.find((x) => x.iso_639_1 === iso && (x.data.title || x.data.name));
  return t ? t.data.title || t.data.name : "";
}
async function resolveTitle(rawId, mediaType, season, episode) {
  const isMovie = mediaType === "movie";
  let id = String(rawId || "").trim().replace(/^tmdb:/, "");
  if (/^tt\d+/.test(id)) {
    const found = await tmdb2(`/find/${id.split(":")[0]}?external_source=imdb_id`);
    const hit = found && ((isMovie ? found.movie_results : found.tv_results) || [])[0];
    if (!hit) return null;
    id = String(hit.id);
  }
  if (!/^\d+$/.test(id)) return null;
  const kind = isMovie ? "movie" : "tv";
  const data = await tmdb2(`/${kind}/${id}?language=es-ES&append_to_response=external_ids,translations,alternative_titles`);
  if (!data || !data.id) return null;
  const es = data.title || data.name || "";
  const original = data.original_title || data.original_name || "";
  const it = pickTranslation(data, "it") || "";
  const en = pickTranslation(data, "en") || "";
  const date = data.release_date || data.first_air_date || "";
  const alt = (data.alternative_titles && (data.alternative_titles.titles || data.alternative_titles.results) || []).filter((t) => ["ES", "MX", "AR", "IT", "US", "GB"].includes(t.iso_3166_1)).map((t) => t.title);
  const ctx = {
    tmdbId: Number(id),
    imdbId: data.external_ids && data.external_ids.imdb_id || data.imdb_id || "",
    isMovie,
    season: isMovie ? void 0 : Number(season) || 1,
    episode: isMovie ? void 0 : Number(episode) || 1,
    year: Number(date.slice(0, 4)) || 0,
    title: { es, it, en, original },
    titles: uniq2([es, it, original, en].concat(alt)),
    posterPath: data.poster_path || "",
    // Episodios por temporada (para webs que numeran los capítulos seguidos).
    seasonCounts: (data.seasons || []).filter((x) => x.season_number > 0).map((x) => [x.season_number, x.episode_count]),
    originalLanguage: data.original_language || "",
    display: es || original
  };
  log(`tmdb ${ctx.tmdbId} ${ctx.imdbId} "${es}" / "${it}" / "${original}" (${ctx.year})`);
  return ctx;
}
function uniq2(list) {
  const seen = /* @__PURE__ */ new Set();
  return list.filter((t) => {
    const k = norm2(t);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
function norm2(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&amp;/g, "&").replace(/[‘’´`']/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

// src/core/streams.js
var LANGS = {
  "es-cast": { flag: "\u{1F1EA}\u{1F1F8}", label: "CASTELLANO", code: "es" },
  "es-lat": { flag: "\u{1F1F2}\u{1F1FD}", label: "LATINO", code: "es" },
  "es-sub": { flag: "\u{1F4AC}\u{1F1EA}\u{1F1F8}", label: "SUB ESP (VOSE)", code: "es" },
  "it-dub": { flag: "\u{1F1EE}\u{1F1F9}", label: "ITA", code: "it" },
  "it-sub": { flag: "\u{1F4AC}\u{1F1EE}\u{1F1F9}", label: "SUB ITA", code: "it" },
  en: { flag: "\u{1F1EC}\u{1F1E7}", label: "ENG", code: "en" }
};
function where(ctx) {
  if (ctx.isMovie) return "Pel\xEDcula";
  if (ctx.anilistId) {
    const t = ctx.season && ctx.tmdbEpisode ? ` \xB7 T${ctx.season}E${ctx.tmdbEpisode}` : "";
    return `Ep. ${ctx.episode}${t}`;
  }
  return `T${ctx.season}E${ctx.episode}`;
}
function makeStream(ctx, opts) {
  const L = LANGS[opts.lang] || { flag: "\u{1F3F3}\uFE0F", label: String(opts.lang || "?").toUpperCase(), code: opts.lang };
  const quality = normalizeQuality(opts.quality);
  const server = opts.server ? " \xB7 " + opts.server : "";
  const lines = [
    `${opts.display || ctx.display} \xB7 ${where(ctx)}`,
    `${L.flag} ${L.label} \xB7 ${quality} \xB7 ${opts.format === "mp4" ? "MP4" : "HLS"}`,
    `${opts.source}${server}`
  ];
  const out = {
    // Nuvio ordena las fuentes de un scraper por nombre: la bandera va primero
    // para que queden agrupadas por idioma.
    name: `${L.flag} ${L.label} \xB7 ${opts.source}${server}`,
    title: lines.join("\n"),
    url: opts.url,
    quality,
    language: L.code,
    type: opts.format === "mp4" ? "mp4" : "m3u8",
    headers: Object.assign({ "User-Agent": UA }, opts.headers || {}),
    provider: opts.providerId
  };
  if (opts.subtitles && opts.subtitles.length) {
    out.subtitles = opts.subtitles.filter((s) => s && s.url).map((s) => ({ url: s.url, language: s.language || s.lang || "Unknown", name: s.name || s.label || s.language || "Sub" }));
  }
  return out;
}
function normalizeQuality(q) {
  const s = String(q || "").toLowerCase();
  if (/2160|4k/.test(s)) return "2160p";
  if (/1080/.test(s)) return "1080p";
  if (/720/.test(s)) return "720p";
  if (/480/.test(s)) return "480p";
  if (/360/.test(s)) return "360p";
  return q ? String(q) : "Auto";
}
function guessFormat(url) {
  return /\.mp4(\?|$)/i.test(url) ? "mp4" : "m3u8";
}
function dedupe(list) {
  const seen = /* @__PURE__ */ new Set();
  return list.filter((s) => {
    if (!s || !s.url || seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });
}
async function pickBestVariant(stream, fetchText) {
  if (!stream || stream.type !== "m3u8") return stream;
  if (/_n\/master\.m3u8|_,n,\.urlset/.test(stream.url)) return stream;
  let text;
  try {
    text = await fetchText(stream.url, stream.headers);
  } catch (_) {
    return stream;
  }
  if (!text || !/#EXT-X-STREAM-INF/i.test(text)) return stream;
  if (/#EXT-X-MEDIA:[^\n]*TYPE=(AUDIO|SUBTITLES)[^\n]*URI=/i.test(text)) return stream;
  const lines = text.split(/\r?\n/);
  let best = null;
  for (let i = 0; i < lines.length; i++) {
    if (!/^#EXT-X-STREAM-INF/i.test(lines[i])) continue;
    let uri = "";
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j].trim();
      if (l && !l.startsWith("#")) {
        uri = l;
        break;
      }
    }
    if (!uri) continue;
    const h = Number((lines[i].match(/RESOLUTION=\d+x(\d+)/i) || [])[1] || 0);
    const bw = Number((lines[i].match(/[^-]BANDWIDTH=(\d+)/i) || [])[1] || 0);
    if (!best || h > best.h || h === best.h && bw > best.bw) best = { h, bw, uri };
  }
  if (!best) return stream;
  const url = resolveUrl(stream.url, best.uri);
  const quality = best.h ? normalizeQuality(`${best.h}p`) : stream.quality;
  const title = stream.title && stream.quality ? stream.title.replace(` \xB7 ${stream.quality} \xB7 `, ` \xB7 ${quality} \xB7 `) : stream.title;
  return Object.assign({}, stream, { url, quality, title });
}
function resolveUrl(base, uri) {
  if (/^https?:\/\//i.test(uri)) return uri;
  if (uri.startsWith("//")) return base.split(":")[0] + ":" + uri;
  const origin2 = (base.match(/^https?:\/\/[^/]+/i) || [""])[0];
  if (uri.startsWith("/")) return origin2 + uri;
  const dir = base.split("?")[0].replace(/[^/]*$/, "");
  const parts = (dir.slice(origin2.length) + uri).split("/");
  const out = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p !== ".") out.push(p);
  }
  return origin2 + out.join("/").replace(/^\/?/, "/");
}

// src/core/provider.js
function defineProvider({ id, run, timeout = 25e3, titles = true, kind = "anime", diag }) {
  const diagCase = diag || (kind === "tmdb" ? ["27205", "movie"] : ["303272", "tv", 1, 7]);
  async function diagnose() {
    startCapture();
    const t0 = Date.now();
    let out = [];
    try {
      out = await getStreamsReal(diagCase[0], diagCase[1], diagCase[2], diagCase[3]);
    } catch (e) {
      log("excepci\xF3n", e && e.message);
    }
    const lines = stopCapture().map((l) => l.replace(`[${id}] `, ""));
    const pick = (re) => lines.filter((l) => re.test(l));
    const rows = [
      `1 ${HAS_TIMERS ? "timers" : "sin timers"} \xB7 ${pick(/^mapeo|^sin mapeo|^camino corto/).join(" ") || "sin l\xEDnea de mapeo"}`,
      `2 ${pick(/candidatos|servidores|ficha/).join(" | ") || "sin b\xFAsqueda"}`,
      `3 fuentes ${out.length} en ${Date.now() - t0} ms (${requestsSoFar()} peticiones) \xB7 ${pick(/error|failed|falla|tryText|tryJson|extractor|excepción|HTTP|timeout/).slice(0, 4).join(" | ") || "sin errores"}`
    ];
    return rows.map((t, i) => ({
      name: `Diagn\xF3stico ${i + 1}`,
      title: t.slice(0, 400),
      url: `https://example.com/diagnostico/${id}/${i + 1}`,
      quality: i === 2 ? `${out.length} fuentes` : "diag",
      type: "mp4"
    }));
  }
  async function getStreams2(tmdbId, mediaType, season, episode) {
    if (String(tmdbId) === "603" && mediaType === "movie") return diagnose();
    return getStreamsReal(tmdbId, mediaType, season, episode);
  }
  async function getStreamsReal(tmdbId, mediaType, season, episode) {
    setLogPrefix(`[${id}]`);
    startBudget(25e3);
    const t0 = Date.now();
    try {
      log("pedido", tmdbId, mediaType, season, episode);
      const ctx = await withTimeout(
        kind === "tmdb" ? resolveTitle(tmdbId, mediaType, season, episode) : resolveAnime(tmdbId, mediaType, season, episode, { titles }),
        15e3,
        "mapping"
      );
      const tMap = Date.now() - t0;
      if (!ctx) {
        log(`sin mapeo (${tMap} ms, ${requestsSoFar()} peticiones)`);
        return [];
      }
      log(`mapeo ${kind === "tmdb" ? ctx.tmdbId + " " + ctx.display : ctx.anilistId + "/" + ctx.malId + " ep " + ctx.episode} (${tMap} ms, ${requestsSoFar()} peticiones)`);
      const streams = await withTimeout(Promise.resolve(run(ctx)), timeout, "scraper");
      const list = (streams || []).filter(Boolean);
      const best = HAS_TIMERS ? await Promise.all(list.map((st) => pickBestVariant(st, (u, h) => getText(u, { headers: h, timeout: 4e3 })).catch(() => st))) : list;
      const out = dedupe(best);
      log(`fuentes ${out.length} en ${Date.now() - t0} ms (scraper ${Date.now() - t0 - tMap} ms)`);
      return out;
    } catch (e) {
      log(`error ${e && e.message} (${Date.now() - t0} ms)`);
      return [];
    }
  }
  return getStreams2;
}

// domains.json
var domains_default = {
  _info: "Dominios de cada web, en orden de preferencia: el scraper usa el primero que responde. Lo mantiene al d\xEDa la action 'dominios' (tools/check-domains.mjs). 'path' es la p\xE1gina que se abre para comprobar el dominio y 'marker' una expresi\xF3n que tiene que aparecer en ella (para no aceptar dominios aparcados o clones). 'streamflix' indica d\xF3nde buscar el dominio en el c\xF3digo de Streamflix Reborn.",
  sites: {
    cine24h: {
      domains: [
        "https://cine24h.online"
      ],
      path: "/",
      marker: "CINE24H|Cine24h",
      streamflix: {
        file: "Cine24hProvider.kt",
        var: "baseUrl"
      }
    },
    poseidonhd2: {
      domains: [
        "https://www.poseidonhd2.co"
      ],
      path: "/",
      marker: "__NEXT_DATA__[\\s\\S]*PoseidonHD|PoseidonHD[\\s\\S]*__NEXT_DATA__",
      streamflix: {
        file: "../utils/UserPreferences.kt",
        var: "DEFAULT_POSEIDON_DOMAIN"
      }
    },
    seriesflix: {
      domains: [
        "https://seriesflixhd.homes",
        "https://seriesflixhd.lol"
      ],
      path: "/",
      marker: "SERIESFLIX|SeriesFlix",
      streamflix: {
        file: "SeriesFlixProvider.kt",
        var: "baseUrl"
      }
    },
    pelisflixhd: {
      domains: [
        "https://pelisflixhd.love",
        "https://pelisflixhd.win"
      ],
      path: "/",
      marker: "PELISFLIX|Pelisflix",
      streamflix: {
        file: "PelisflixHdProvider.kt",
        var: "baseUrl"
      }
    },
    seriesturcas: {
      domains: [
        "https://kaj.seriesturcastv.to",
        "https://tbg.seriesturcastv.to"
      ],
      path: "/home/",
      marker: "Series Turcas",
      streamflix: {
        file: "SeriesTurcasProvider.kt",
        var: "baseUrl"
      }
    },
    streamingcommunity: {
      domains: [
        "https://streamingunity.day",
        "https://streamingunity.fun"
      ],
      path: "/it",
      marker: "data-page=[\\s\\S]*StreamingCommunity|StreamingCommunity[\\s\\S]*data-page=",
      streamflix: {
        file: "StreamingCommunityProvider.kt",
        var: "DEFAULT_DOMAIN"
      }
    },
    cb01: {
      domains: [
        "https://cb01one.website",
        "https://cb01one.site",
        "https://cb01official.uno"
      ],
      path: "/",
      marker: "CB01",
      streamflix: {
        file: "CB01Provider.kt",
        var: "baseUrl"
      }
    },
    animeunity: {
      domains: [
        "https://animeunity.cv",
        "https://animeunity.cx"
      ],
      path: "/",
      marker: "AnimeUnity",
      streamflix: {
        file: "AnimeUnityProvider.kt",
        var: "DEFAULT_BASE_URL"
      }
    },
    animesaturn: {
      domains: [
        "https://www.animesaturn.net"
      ],
      path: "/",
      marker: "AnimeSaturn",
      streamflix: {
        file: "AnimeSaturnProvider.kt",
        var: "baseUrl"
      }
    },
    animeworld: {
      domains: [
        "https://www.animeworld.ac"
      ],
      path: "/",
      marker: "AnimeWorld",
      streamflix: {
        file: "AnimeWorldProvider.kt",
        var: "URL"
      }
    },
    embed69: {
      domains: [
        "https://embed69.org"
      ],
      path: "/f/tt1375666/",
      marker: "dataLink",
      headers: {
        Referer: "https://flixlatam.com/"
      }
    },
    videoapp: {
      domains: [
        "https://videoapp.zip"
      ],
      path: "/e/movie/27205",
      marker: 'id="frame"'
    },
    moviemaster: {
      domains: [
        "https://api.moviemaster.lat"
      ],
      path: "/e/movie/27205",
      marker: "PM_UI",
      headers: {
        Referer: "https://api.moviemaster.lat/",
        "Sec-Fetch-Dest": "iframe",
        "Sec-Fetch-Mode": "navigate"
      }
    }
  }
};

// src/core/domains.js
var cache = {};
function domainsOf(id) {
  const site = domains_default.sites[id];
  if (!site) throw new Error("sitio sin dominios: " + id);
  return site.domains;
}
function primaryDomain(id) {
  return domainsOf(id)[0];
}
function blocked(status, text) {
  return (status === 403 || status === 503) && /Just a moment|cf-chl|DDoS-Guard|Attention Required/i.test(text.slice(0, 3e3));
}
async function siteBase(id) {
  if (cache[id]) return cache[id];
  const site = domains_default.sites[id];
  if (site.domains.length === 1) {
    cache[id] = { base: site.domains[0], html: "" };
    return cache[id];
  }
  for (const d of site.domains) {
    try {
      const res = await request(d + (site.path || "/"), { headers: site.headers || {}, timeout: 6e3 });
      const html = await res.text();
      if (res.ok && !blocked(res.status, html)) {
        cache[id] = { base: origin(res.url || d) || d, html };
        if (d !== site.domains[0]) log("dominio alternativo", cache[id].base);
        return cache[id];
      }
      log("dominio no responde", d, res.status);
    } catch (e) {
      log("dominio falla", d, e && e.message);
    }
  }
  cache[id] = { base: site.domains[0], html: "" };
  return cache[id];
}

// src/providers/animesaturn.js
var BASE = primaryDomain("animesaturn");
var HEADERS = { Referer: `${BASE}/` };
async function search(q, dub) {
  const html = await getText(`${BASE}/filter?key=${encodeURIComponent(q)}`, { headers: HEADERS });
  const out = [];
  const re = /<a href="(\/anime\/[^"]+)" class="ac[^"]*">[\s\S]*?alt="([^"]*)"/g;
  let m;
  while (m = re.exec(html)) out.push({ href: m[1], title: decodeHtml(m[2]) });
  const seen = /* @__PURE__ */ new Set();
  const isDub = (x) => /-ita-[A-Za-z0-9]+$/.test(x.href);
  return out.filter((x) => (dub ? isDub(x) : !isDub(x)) && (seen.has(x.href) ? false : seen.add(x.href)));
}
async function findAnime(ctx, dub) {
  const queries = searchQueries(ctx);
  const lists = await Promise.all(queries.map((q) => search(q, dub).catch((e) => {
    log("b\xFAsqueda falla", e && e.message);
    return [];
  })));
  const seen = /* @__PURE__ */ new Set();
  const ranked = lists.flat().filter((r) => seen.has(r.href) ? false : seen.add(r.href)).map((r) => ({ ...r, score: titleScore(r.title.replace(/\s*\(ITA\)/i, ""), ctx) })).sort((a, b) => b.score - a.score).slice(0, 4);
  const pages = await Promise.all(ranked.map((r) => getText(BASE + r.href, { headers: HEADERS }).catch(() => null)));
  for (let i = 0; i < pages.length; i++) {
    const html = pages[i];
    if (!html) continue;
    const al = (html.match(/anilist\.co\/anime\/(\d+)/) || [])[1];
    const mal = (html.match(/myanimelist\.net\/anime\/(\d+)/) || [])[1];
    if (Number(al) === ctx.anilistId || ctx.malId && Number(mal) === ctx.malId) return ranked[i].href;
  }
  return null;
}
function xorDecode(b64, key) {
  const raw = atob(b64);
  let out = "";
  for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  return out;
}
async function runFor(ctx, dub, providerId) {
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
    headers: { Referer: embedUrl }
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
      headers: { Referer: `${embedOrigin}/`, Origin: embedOrigin }
    })
  ];
}
var getStreams = defineProvider({
  id: "animesaturn",
  run: async (ctx) => (await Promise.all([runFor(ctx, false, "animesaturn"), runFor(ctx, true, "animesaturn").catch(() => [])])).flat()
});
