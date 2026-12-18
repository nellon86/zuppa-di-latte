// Generado desde src/ con tools/build.mjs. No editar a mano.

var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/providers/cine24h.js
var cine24h_exports = {};
__export(cine24h_exports, {
  getStreams: () => getStreams
});
module.exports = __toCommonJS(cine24h_exports);

// src/core/http.js
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var HAS_TIMERS = typeof setTimeout === "function";
function limitServers(list, max = 3) {
  if (HAS_TIMERS) return list;
  if (budgetStart && Date.now() - budgetStart > 12e3) return list.slice(0, 1);
  return list.slice(0, max);
}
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
function absolute(base, path) {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("//")) return "https:" + path;
  return origin(base) + (path.startsWith("/") ? "" : "/") + path;
}
function decodeHtml(s) {
  return String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x27;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
async function settle(promises) {
  const out = await Promise.all(promises.map((p) => Promise.resolve(p).catch((e) => {
    log("task failed", e && e.message);
    return null;
  })));
  return out;
}
function allMatches(text, re) {
  const out = [];
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m;
  while (m = r.exec(String(text || ""))) {
    out.push(m);
    if (m[0] === "") r.lastIndex++;
  }
  return out;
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
async function anilistSearch(search, format) {
  const query = "query($s:String){Page(perPage:8){media(search:$s,type:ANIME){id idMal format episodes seasonYear title{romaji english native} synonyms}}}";
  try {
    const res = await getJson("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables: { s: search } }),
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
    const k = norm(t);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&amp;/g, "&").replace(/[‘’´`']/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}
function titleMatches(candidate, ctx) {
  const c = norm(String(candidate || "").replace(/\((?:19|20)\d\d\)\s*$/, "").replace(/\[[^\]]*\]/g, ""));
  if (!c) return false;
  return ctx.titles.some((t) => norm(t) === c);
}
function yearMatches(y, ctx, tolerance = 1) {
  const n = Number(y);
  if (!n || !ctx.year) return true;
  return Math.abs(n - ctx.year) <= tolerance;
}
function queries(ctx, order = ["es", "original"]) {
  const out = [];
  for (const k of order) {
    const t = ctx.title[k];
    if (t && !out.some((x) => norm(x) === norm(t))) out.push(t);
  }
  return out;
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
function defineProvider({ id, run: run2, timeout = 25e3, titles = true, kind = "anime", diag }) {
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
      const streams = await withTimeout(Promise.resolve(run2(ctx)), timeout, "scraper");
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

// src/core/extractors.js
var import_crypto_js = __toESM(require("crypto-js"), 1);
function unpack(source) {
  const m = source.match(/}\s*\(\s*(['"])([\s\S]*?)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])([\s\S]*?)\5\.split\(\s*['"]\|['"]\s*\)/);
  if (!m) return null;
  let p = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
  const a = parseInt(m[3], 10);
  let c = parseInt(m[4], 10);
  const k = m[6].split("|");
  const enc = (n) => (n < a ? "" : enc(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
  const dict = {};
  while (c--) dict[enc(c)] = k[c] || enc(c);
  return p.replace(/\b\w+\b/g, (w) => dict[w] !== void 0 ? dict[w] : w);
}
function firstMedia(text) {
  const m3u8 = text.match(/https?:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/);
  if (m3u8) return m3u8[0];
  const mp4 = text.match(/https?:\/\/[^"'\s\\]+\.mp4[^"'\s\\]*/);
  return mp4 ? mp4[0] : null;
}
async function yourUpload(url, referer) {
  const html = await getText(url, { headers: { Referer: referer || "https://www.yourupload.com/" }, timeout: 6e3 });
  const m = html.match(/og:video"\s+content="([^"]+)"/) || html.match(/file:\s*'([^']+\.mp4[^']*)'/);
  if (!m || !/^https?:\/\//.test(m[1]) || /novideo/i.test(m[1])) return null;
  return { url: m[1], headers: { Referer: "https://www.yourupload.com/" }, quality: "HD" };
}
async function mp4Upload(url) {
  const html = await getText(url, { headers: { Referer: "https://www.mp4upload.com/" }, timeout: 6e3 });
  const m = html.match(/src:\s*"(https?:\/\/[^"]+\.mp4[^"]*)"/);
  if (!m) return null;
  return { url: m[1], headers: { Referer: "https://www.mp4upload.com/" }, quality: "HD" };
}
async function zilla(url) {
  const id = (url.match(/\/play\/([a-f0-9]{32})/) || [])[1];
  if (!id) return null;
  return {
    url: `https://player.zilla-networks.com/m3u8/${id}`,
    headers: { Referer: "https://player.zilla-networks.com/" },
    quality: "1080p",
    format: "m3u8"
  };
}
var WISH_MIRRORS = ["swdyu.com", "playerwish.com", "embedwish.com"];
async function packedPage(url, referer) {
  const res = await request(url, { headers: { Referer: referer || origin(url) + "/" }, timeout: 6e3 });
  const html = await res.text();
  const finalUrl = res.url || url;
  const jump = html.length < 2e3 && html.match(/location\.(?:replace|href)\s*[=(]\s*['"]([^'"]+)['"]/);
  if (jump) return { html: await getText(absolute(finalUrl, jump[1]), { headers: { Referer: finalUrl }, timeout: 6e3 }), url: finalUrl };
  return { html, url: finalUrl };
}
var VH_KEY_CHARS = ["\u{1D54A}", "\u{1D53C}", "\u{1D56E}", "\u{1D681}", "\u{1D53C}", "\u{1D683}", "\u{1D4DA}", "\u{1D4D4}", "\u{1D4E8}", "\u{1D7D9}", "\u{1D7DA}", "\u{1D7DB}"];
var VH_SALT_CHARS = ["\u{1F510}", "\u{1F5DD}\uFE0F", "\u{1F511}", "\u{1F6AA}", "\u{1F6E1}\uFE0F", "\u26A1"];
function vhHex(chars) {
  return chars.map((c) => c.codePointAt(0).toString(16)).join("");
}
function vhKeyIv(host) {
  const key = (vhHex(VH_KEY_CHARS) + Math.floor(Date.now() / 864e5).toString(16)).slice(0, 32).padEnd(32, "0");
  const hostHex = import_crypto_js.default.enc.Utf8.parse(host).toString(import_crypto_js.default.enc.Hex);
  const iv = (vhHex(VH_SALT_CHARS) + hostHex).slice(0, 32).padEnd(32, "0");
  return { key: import_crypto_js.default.enc.Hex.parse(key), iv: import_crypto_js.default.enc.Hex.parse(iv) };
}
async function vidhigh(pageUrl) {
  const host = (pageUrl.match(/^https?:\/\/([^/?#]+)/) || [])[1];
  const slug = pageUrl.split(/[?#]/)[0].split("/").filter(Boolean).pop();
  if (!host || !slug) return null;
  const { key, iv } = vhKeyIv(host);
  const c = import_crypto_js.default.AES.encrypt(slug, key, { iv, mode: import_crypto_js.default.mode.CBC, padding: import_crypto_js.default.pad.Pkcs7 }).ciphertext.toString(import_crypto_js.default.enc.Hex);
  const res = await request(`https://${host}/api/stream/tracking?c=${c}&transport=body`, {
    headers: { Referer: pageUrl, Accept: "application/json, text/plain, */*" },
    timeout: 6e3
  });
  let enc = res.headers && res.headers.get ? res.headers.get("x-tracking") : null;
  if (!enc) {
    try {
      enc = (JSON.parse(await res.text()) || {}).tracking;
    } catch (_) {
    }
  }
  if (!enc) return null;
  const plain = import_crypto_js.default.AES.decrypt({ ciphertext: import_crypto_js.default.enc.Hex.parse(enc) }, key, { iv, mode: import_crypto_js.default.mode.CBC, padding: import_crypto_js.default.pad.Pkcs7 }).toString(import_crypto_js.default.enc.Utf8);
  const data = JSON.parse(plain);
  const stream = data.stream || {};
  const media = stream.hls || stream.sources && stream.sources[0] && stream.sources[0].file || stream.file;
  if (!media) return null;
  return { url: media, headers: { Referer: `https://${host}/`, Origin: `https://${host}` }, quality: "1080p", format: "m3u8" };
}
async function packedPlayer(url, referer) {
  let page = await packedPage(url, referer).catch(() => ({ html: "", url }));
  let pageUrl = page.url;
  let html = page.html;
  if (html.indexOf("eval(function(p,a,c,k,e,d)") < 0 && /\/assets\/index-[^"]+\.js/.test(html) && /<title>Loading<\/title>/i.test(html)) {
    const res = await vidhigh(pageUrl).catch((e) => {
      log("vidhigh falla", e && e.message);
      return null;
    });
    if (res) {
      res.server = "VidHide";
      return res;
    }
  }
  if (html.indexOf("eval(function(p,a,c,k,e,d)") < 0 && /wish|hglink|dhcplay|swdyu|cybervynx|davioad/i.test(url)) {
    const id = (url.match(/\/(?:e|f|v|embed)\/([a-z0-9]+)/i) || [])[1];
    for (const host of id ? HAS_TIMERS ? WISH_MIRRORS : WISH_MIRRORS.slice(0, 1) : []) {
      const alt = `https://${host}/e/${id}`;
      const page2 = await getText(alt, { headers: { Referer: alt }, timeout: 6e3 }).catch(() => "");
      if (page2.indexOf("eval(function(p,a,c,k,e,d)") >= 0) {
        html = page2;
        pageUrl = alt;
        break;
      }
    }
  }
  let text = html;
  const i = html.indexOf("eval(function(p,a,c,k,e,d)");
  if (i >= 0) {
    const unpacked = unpack(html.slice(i));
    if (unpacked) text = unpacked;
  }
  const links = text.match(/https?:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/g) || [];
  let media = links.find((l) => /master|index/.test(l)) || links[0];
  if (!media) {
    const rel = text.match(/["'](\/[^"']+\.m3u8[^"']*)["']/);
    if (rel) media = origin(pageUrl) + rel[1];
  }
  if (!media) media = firstMedia(text);
  if (!media) return null;
  return { url: media, headers: { Referer: origin(pageUrl) + "/", Origin: origin(pageUrl) }, quality: "HD", format: /\.mp4/.test(media) ? "mp4" : "m3u8" };
}
function voeDecode(enc, noise) {
  let t = enc.replace(/[a-zA-Z]/g, (c) => {
    const top = c <= "Z" ? 90 : 122;
    const n = c.charCodeAt(0) + 13;
    return String.fromCharCode(n <= top ? n : n - 26);
  });
  for (const x of noise || ["@$", "^^", "~@", "%?", "*~", "!!", "#&"]) t = t.split(x).join("");
  try {
    const step = atob(t);
    let shifted = "";
    for (let i = 0; i < step.length; i++) shifted += String.fromCharCode(step.charCodeAt(i) - 3);
    return JSON.parse(atob(shifted.split("").reverse().join("")));
  } catch (_) {
    return null;
  }
}
async function voe(url, referer) {
  let current = url;
  let html = "";
  for (let i = 0; i < 3; i++) {
    const res = await request(current, { headers: { Referer: i === 0 && referer ? referer : current }, timeout: 6e3 });
    if (!res.ok) return null;
    html = await res.text();
    if (res.url) current = res.url;
    const jump = html.length < 4e3 && html.match(/window\.location\.href\s*=\s*['"]([^'"]+)['"]/i);
    if (!jump) break;
    current = absolute(current, jump[1]);
  }
  const headers = { Referer: origin(current) + "/" };
  const block = html.match(/<script type="application\/json">([\s\S]*?)<\/script>(?:\s*<script[^>]*src=["']([^"']+)["'])?/i);
  if (block) {
    let enc = "";
    try {
      const d = JSON.parse(block[1].trim());
      enc = Array.isArray(d) ? d[0] : d;
    } catch (_) {
    }
    let data = enc ? voeDecode(enc) : null;
    if (!data && enc && block[2]) {
      const loader = await getText(absolute(current, block[2]), { headers: { Referer: current }, timeout: 5e3 }).catch(() => "");
      const list = (loader.match(/\[(?:\s*'[^']{1,10}'\s*,?){4,12}\]/) || loader.match(/\[(?:\s*"[^"]{1,10}"\s*,?){4,12}\]/) || [])[0];
      if (list) data = voeDecode(enc, (list.match(/['"]([^'"]{1,10})['"]/g) || []).map((x) => x.slice(1, -1)));
    }
    const video = data && (data.source || data.direct_access_url);
    if (video) return { url: video, headers, quality: "720p", format: /\.mp4/.test(video) ? "mp4" : "m3u8" };
  }
  const hls = html.match(/['"]hls['"]\s*:\s*['"]([^'"]+)['"]/i);
  if (hls) {
    const v = /^aHR0/.test(hls[1]) ? atob(hls[1]) : hls[1];
    return { url: v, headers, quality: "720p", format: "m3u8" };
  }
  return null;
}
async function uqload(url, referer) {
  const embed = /embed-/.test(url) ? url : url.replace(/(uqloads?\.[a-z]+\/)(?!embed-)/, "$1embed-");
  const html = await getText(embed, { headers: { Referer: referer || embed }, timeout: 6e3 });
  const m = html.match(/sources\s*:\s*\[\s*["']([^"']+)["']/);
  if (!m || !/^https?:\/\//.test(m[1])) return null;
  return { url: m[1], headers: { Referer: origin(embed) + "/" }, quality: "HD", format: /\.mp4/.test(m[1]) ? "mp4" : "m3u8" };
}
function normalizeUrl(url) {
  let u = String(url || "").trim();
  if (u.startsWith("//")) u = "https:" + u;
  u = u.replace(/^(https?:\/\/[^/]*voe[^/]*\/)(?:e\/)?([a-z0-9]+)\/download.*$/i, "$1e/$2");
  u = u.replace(/^https?:\/\/[^/]*vidmoly[^/]*\/dl\/([a-z0-9]+).*$/i, "https://vidmoly.to/embed-$1.html");
  u = u.replace(/^(https?:\/\/[^/]*esprinahy[^/]*)\/d\//i, "$1/f/");
  u = u.replace(/^(https?:\/\/[^/]*(?:dood|dsvplay|playmogo|myvidplay|d000d|do7go)[^/]*)\/d\//i, "$1/e/");
  return u;
}
async function vimeos(url, referer) {
  const embedOrigin = origin(url);
  let html = await getText(url, { headers: { Referer: referer || embedOrigin + "/" }, timeout: 7e3 });
  const form = html.match(/<form[^>]+id="playback"[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/i);
  if (form) {
    const fields = [];
    const re = /<input[^>]+name="([^"]+)"[^>]*value="([^"]*)"/g;
    let m;
    while (m = re.exec(form[2])) fields.push(encodeURIComponent(m[1]) + "=" + encodeURIComponent(decodeHtml(m[2])));
    html = await getText(absolute(url, decodeHtml(form[1])), {
      method: "POST",
      headers: { Referer: url, Origin: embedOrigin, "Content-Type": "application/x-www-form-urlencoded" },
      body: fields.join("&"),
      timeout: 7e3
    });
  }
  const grant = html.match(/"pgRuntimeGrant"\s*:\s*\{\s*"credential"\s*:\s*"([0-9a-f]{64})"\s*,\s*"url"\s*:\s*"([^"]+)"/);
  if (grant) {
    const media = grant[2].replace(/\\\//g, "/");
    return {
      url: media,
      headers: { Referer: embedOrigin + "/", Origin: embedOrigin, "X-XVS-Playback": grant[1] },
      quality: "1080p",
      format: "m3u8"
    };
  }
  const i = html.indexOf("eval(function(p,a,c,k,e,d)");
  const text = i >= 0 ? unpack(html.slice(i)) || html : html;
  const file = (text.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/) || [])[1];
  if (!file) return null;
  return { url: file, headers: { Referer: embedOrigin + "/", Origin: embedOrigin }, quality: "1080p", format: "m3u8" };
}
async function videoapp(url) {
  const html = await getText(url, { headers: { Referer: "https://videoapp.zip/" }, timeout: 7e3 });
  const frame = (html.match(/<iframe[^>]+id="frame"[^>]+src="([^"]+)"/i) || html.match(/<iframe[^>]+src="([^"]*vimeos[^"]+)"/i) || [])[1];
  if (!frame) return null;
  const res = await vimeos(decodeHtml(frame), url);
  if (res) res.server = "Vimeos";
  return res;
}
async function mixdrop(url) {
  const embed = url.replace(/\/(?:f|emb)\//, "/e/").replace(/^(https?:\/\/[^/]+\/e\/[^/?#]+).*$/i, "$1");
  const html = await getText(embed, { headers: { Referer: embed }, timeout: 7e3 });
  const i = html.indexOf("eval(function(p,a,c,k,e,d)");
  const text = i >= 0 ? unpack(html.slice(i)) || html : html;
  const m = text.match(/wurl\s*=\s*"([^"]+)"/);
  if (!m) return null;
  const src = m[1].startsWith("//") ? "https:" + m[1] : m[1];
  return { url: src, headers: { Referer: origin(embed) + "/" }, quality: "HD", format: "mp4" };
}
async function dood(url) {
  const embed = url.replace(/\/d\//, "/e/");
  const res = await request(embed, { headers: { Referer: embed }, timeout: 7e3 });
  if (!res.ok) return null;
  const html = await res.text();
  const finalUrl = res.url || embed;
  const md5 = (html.match(/\/pass_md5\/[^'"\s<]+/) || [])[0];
  if (!md5) return null;
  const base = origin(finalUrl);
  const prefix = (await getText(base + md5, { headers: { Referer: finalUrl }, timeout: 6e3 })).trim();
  if (!/^https?:/.test(prefix)) return null;
  const token = (html.match(/[?&]token=([A-Za-z0-9_-]+)/) || [])[1] || md5.split("/").pop();
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let rnd = "";
  for (let k = 0; k < 10; k++) rnd += abc[Math.floor(Math.random() * abc.length)];
  return {
    url: `${prefix}${rnd}?token=${token}&expiry=${Date.now()}`,
    headers: { Referer: base + "/" },
    quality: "HD",
    format: "mp4"
  };
}
async function nupload(url, referer) {
  const nested = (url.match(/[?&]url=([^&]+)/) || [])[1];
  if (nested) return extract(decodeURIComponent(nested), referer);
  const html = await getText(url, { headers: { Referer: referer || origin(url) + "/" }, timeout: 7e3 });
  const fe = html.match(/(\w+)\.forEach\(function \w+\(value\)\s*\{\s*\w+\s*\+=\s*String\.fromCharCode\(parseInt\(atob\(value\)\.replace\(\/\\D\/g,\s*''\)\)\s*-\s*(\d+)\)/);
  if (fe) {
    const arr = html.match(new RegExp("var\\s+" + fe[1] + "\\s*=\\s*\\[([^\\]]+)\\]"));
    const sess = (html.match(/var sesz\s*=\s*"([^"]+)"/) || [])[1];
    if (arr) {
      let file = "";
      for (const v of arr[1].match(/"([^"]+)"/g) || []) file += String.fromCharCode(parseInt(atob(v.slice(1, -1)).replace(/\D/g, ""), 10) - Number(fe[2]));
      if (/^https?:/.test(file)) {
        return { url: file + (sess ? "?s=" + sess : ""), headers: { Referer: origin(url) + "/" }, quality: "HD", format: "m3u8" };
      }
    }
  }
  const i = html.indexOf("eval(function(p,a,c,k,e,d)");
  const text = i >= 0 ? (unpack(html.slice(i)) || "") + html : html;
  const iframe = (text.match(/<iframe[^>]+src=["']([^"']+)["']/i) || [])[1];
  if (iframe && isSupported(absolute(url, iframe)) && !/nupload/i.test(iframe)) return extract(absolute(url, iframe), url);
  const media = (text.match(/["'](?:file|src|hls\d*)["']?\s*[:=]\s*["']((?:https?:)?\/\/?[^"']+\.(?:m3u8|mp4)[^"']*)["']/i) || [])[1] || firstMedia(text);
  if (!media) return null;
  const full = absolute(url, media);
  return { url: full, headers: { Referer: origin(url) + "/", Origin: origin(url) }, quality: "HD", format: /\.mp4/.test(full) ? "mp4" : "m3u8" };
}
async function stayonline(url, referer) {
  const id = (url.match(/\/[le]\/([A-Za-z0-9]+)/) || [])[1];
  if (!id) return null;
  const text = await getText("https://stayonline.pro/ajax/linkEmbedView.php", {
    method: "POST",
    headers: {
      Referer: "https://stayonline.pro/",
      "X-Requested-With": "XMLHttpRequest",
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: `id=${id}&ref=`,
    timeout: 7e3
  });
  let target = null;
  try {
    const j = JSON.parse(text);
    target = j && j.data && j.data.value;
  } catch (_) {
  }
  if (!target || /stayonline/.test(target)) return null;
  const res = await extract(target, referer);
  return res;
}
async function vixcloud(url, referer) {
  const html = await getText(url, { headers: { Referer: referer || origin(url) + "/" }, timeout: 8e3 });
  const videoId = (html.match(/window\.video\s*=\s*\{\s*id\s*:\s*['"]?(\d+)/) || [])[1] || (url.match(/\/embed\/(\d+)/) || [])[1];
  const block = (html.split("window.masterPlaylist")[1] || "").slice(0, 1500);
  const token = (block.match(/['"]token['"]\s*:\s*['"]([^'"]+)['"]/) || [])[1];
  const expires = (block.match(/['"]expires['"]\s*:\s*['"]([^'"]+)['"]/) || [])[1];
  if (!videoId || !token) return null;
  const fhd = /window\.canPlayFHD\s*=\s*true/.test(html);
  const hasB = /[?&]b=1/.test((block.match(/url\s*:\s*['"]([^'"]+)['"]/) || [])[1] || "");
  let playlist = `${origin(url)}/playlist/${videoId}?token=${encodeURIComponent(token)}`;
  if (expires) playlist += `&expires=${encodeURIComponent(expires)}`;
  if (hasB) playlist += "&b=1";
  if (fhd) playlist += "&h=1";
  return { url: playlist, headers: { Referer: origin(url) + "/" }, quality: fhd ? "1080p" : "720p", format: "m3u8" };
}
var PACKED = /(vidhigh|vidhide|ryderjet|callistanise|filelions|streamwish|swdyu|wishembed|strwish|playerwish|dhcplay|hlswish|mivalyo|dinisglows|vidhidepro|vidhidevip|cdnwish|hglink|morencius|esprinahy|lulustream|luluvdo|lulu\.st|supervideo|streamhg|davioad|dumbalag)/i;
var HOSTS = [
  { re: /videoapp\.zip/i, name: "Vimeos", fn: videoapp },
  { re: /vimeos\.net/i, name: "Vimeos", fn: vimeos },
  { re: /yourupload\.com/i, name: "YourUpload", fn: yourUpload },
  { re: /mp4upload\.com/i, name: "MP4Upload", fn: mp4Upload },
  { re: /zilla-networks\.com/i, name: "Zilla", fn: zilla },
  { re: /voe\.sx|voe-unblock|voeunbl|\/\/voe\./i, name: "Voe", fn: voe },
  { re: /uqloads?\./i, name: "Uqload", fn: uqload },
  { re: /m[i1]+x+drop|mxdrop|mixdrp/i, name: "MixDrop", fn: mixdrop },
  { re: /dood|dsvplay|playmogo|myvidplay|d000d|do7go/i, name: "Dood", fn: dood },
  { re: /nupload|nupupload/i, name: "Nupload", fn: nupload },
  { re: /stayonline\.pro/i, name: "StayOnline", fn: stayonline },
  { re: /vixcloud|vixsrc/i, name: "VixCloud", fn: vixcloud },
  { re: PACKED, name: "VidHide", fn: packedPlayer }
];
function prettyName(url, fallback) {
  const map = [
    [/lulu/i, "Lulustream"],
    [/streamwish|hglink|swdyu|wish|hlswish|dhcplay|strwish/i, "StreamWish"],
    [/supervideo/i, "SuperVideo"],
    [/esprinahy/i, "Esprinahy"]
  ];
  for (const [re, n] of map) if (re.test(url)) return n;
  return fallback;
}
function hostRank(url) {
  const order = ["Vimeos", "VidHide", "StreamWish", "Filemoon", "Voe", "VixCloud", "YourUpload", "MP4Upload", "VidMoly", "Nupload", "MixDrop", "Dood", "Uqload", "Zilla"];
  const name = hostName(url);
  const i = order.indexOf(name);
  return i < 0 ? 99 : i;
}
function hostName(url) {
  const h = HOSTS.find((x) => x.re.test(url));
  return h ? h.fn === packedPlayer ? prettyName(url, h.name) : h.name : null;
}
function isSupported(url) {
  return !!hostName(url);
}
async function extract(rawUrl, referer) {
  const url = normalizeUrl(rawUrl);
  const h = HOSTS.find((x) => x.re.test(url));
  if (!h) return null;
  try {
    const res = await h.fn(url, referer);
    if (res && !res.server) res.server = hostName(url);
    return res;
  } catch (e) {
    log("extractor", h.name, e && e.message);
    return null;
  }
}

// src/core/site.js
async function resolveServers(ctx, list, { source, providerId, referer, perLang = 3 }) {
  const seen = /* @__PURE__ */ new Set();
  const count = {};
  const picked0 = list.filter((s) => s && s.url && isSupported(s.url)).sort((a, b) => hostRank(a.url) - hostRank(b.url)).filter((s) => {
    if (seen.has(s.url)) return false;
    seen.add(s.url);
    count[s.lang] = (count[s.lang] || 0) + 1;
    return count[s.lang] <= perLang;
  });
  const picked = limitServers(picked0, 4);
  log("servidores", list.length, "usados", picked.length);
  const results = await settle(picked.map((s) => extract(s.url, s.referer || referer)));
  return results.map(
    (r, i) => r ? makeStream(ctx, {
      lang: picked[i].lang,
      source,
      server: r.server,
      providerId,
      url: r.url,
      quality: r.quality,
      format: r.format,
      headers: r.headers
    }) : null
  ).filter(Boolean);
}
function spanishLang(text, fallback = "es-lat") {
  const t = String(text || "").toLowerCase();
  if (/sub|vose|original|ingl[eé]s|english/.test(t)) return "es-sub";
  if (/castellano|espa[nñ]a|\besp\b|spain|cast\b/.test(t)) return "es-cast";
  if (/latino|lat\b|mexic/.test(t)) return "es-lat";
  return fallback;
}

// src/providers/cine24h.js
var BASE = primaryDomain("cine24h");
var HEADERS = { Referer: `${BASE}/` };
function pageYear(html) {
  return (html.match(/class="Date[^"]*"[^>]*>\s*(\d{4})/) || [])[1];
}
async function findItem(ctx) {
  const kind = ctx.isMovie ? "peliculas" : "series";
  for (const q of queries(ctx, ["es", "original"])) {
    const html = await getText(`${BASE}/?s=${encodeURIComponent(q)}`, { headers: HEADERS }).catch(() => "");
    const cands = allMatches(html, /<article class="TPost[^"]*">\s*<a href="([^"]+)"[\s\S]*?<h2[^>]*>([^<]+)<\/h2>/).map((m) => ({ href: m[1], title: decodeHtml(m[2]) })).filter((c) => c.href.includes(`/${kind}/`) && titleMatches(c.title, ctx));
    for (const c of cands.slice(0, 3)) {
      const page = await getText(c.href, { headers: HEADERS }).catch(() => "");
      if (yearMatches(pageYear(page), ctx)) return { url: c.href, html: page };
    }
  }
  return null;
}
async function serversFrom(html) {
  const opts = allMatches(html, /<li[^>]+data-src="([A-Za-z0-9+/=]+)"[^>]*>([\s\S]*?)<\/li>/).map((m) => {
    let url = "";
    try {
      url = atob(m[1]);
    } catch (_) {
    }
    const label = m[2].replace(/<span class="nmopt">[^<]*<\/span>/, "").replace(/<[^>]+>/g, " ");
    return { url, lang: spanishLang(label, "es-lat") };
  });
  const frames = await settle(opts.map((o) => o.url ? getText(o.url, { headers: HEADERS, timeout: 6e3 }) : null));
  return opts.map((o, i) => ({ lang: o.lang, url: decodeHtml(((frames[i] || "").match(/<iframe[^>]+src=["']([^"']+)["']/i) || [])[1] || "") })).filter((x) => /^https?:/.test(x.url));
}
async function run(ctx) {
  BASE = (await siteBase("cine24h")).base;
  HEADERS.Referer = `${BASE}/`;
  const item = await findItem(ctx);
  if (!item) {
    log("no encontrada");
    return [];
  }
  let html = item.html;
  if (!ctx.isMovie) {
    let ep = null;
    for (const box of html.split(/class="[^"]*AABox[^"]*"/).slice(1)) {
      const title = ((box.match(/class="Title[^"]*"[^>]*>([^<]+)/) || [])[1] || "").trim();
      if (Number((title.match(/(\d+)\s*$/) || [])[1]) !== ctx.season) continue;
      for (const row of box.split(/<tr\b/).slice(1)) {
        const num = Number((row.match(/class="Num">\s*(\d+)/) || [])[1]);
        const href = (row.match(/<a href="([^"]+)"/) || [])[1];
        if (num === ctx.episode && href) ep = href;
      }
    }
    if (!ep) {
      log("episodio no encontrado", ctx.season, ctx.episode);
      return [];
    }
    html = await getText(ep, { headers: HEADERS });
  }
  const list = await serversFrom(html);
  return resolveServers(ctx, list, { source: "Cine24h", providerId: "cine24h", referer: `${BASE}/`, perLang: 3 });
}
var getStreams = defineProvider({ id: "cine24h", kind: "tmdb", run });
