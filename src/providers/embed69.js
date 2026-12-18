// FlixLatam · SoloLatino: ambas webs usan el reproductor embed69, que se abre
// con el ID de IMDb. Trae latino, castellano y subtitulado, cada uno con sus
// servidores; los enlaces van cifrados con AES (clave = SHA-256 de
// LINK_CHALLENGE + LINK_SALT, que vienen en la propia página).

import CryptoJS from "crypto-js";
import { defineProvider } from "../core/provider.js";
import { makeStream } from "../core/streams.js";
import { extract, isSupported, hostRank } from "../core/extractors.js";
import { getText, log, settle, limitServers } from "../core/http.js";
import { pad2 } from "../core/tmdb.js";
import { siteBase } from "../core/domains.js";

const LANG = { LAT: "es-lat", ESP: "es-cast", CAST: "es-cast", SUB: "es-sub" };

function decrypt(b64, keyHex) {
  try {
    const raw = CryptoJS.enc.Base64.parse(b64);
    const iv = CryptoJS.lib.WordArray.create(raw.words.slice(0, 4), 16);
    const ct = CryptoJS.lib.WordArray.create(raw.words.slice(4), raw.sigBytes - 16);
    const out = CryptoJS.AES.decrypt({ ciphertext: ct }, CryptoJS.enc.Hex.parse(keyHex), { iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 });
    return out.toString(CryptoJS.enc.Utf8).replace(/`/g, "").trim();
  } catch (_) {
    return "";
  }
}

async function run(ctx) {
  if (!ctx.imdbId) {
    log("sin ID de IMDb");
    return [];
  }
  const path = ctx.isMovie ? ctx.imdbId : `${ctx.imdbId}-${ctx.season}x${pad2(ctx.episode)}`;
  const { base } = await siteBase("embed69");
  const html = await getText(`${base}/f/${path}/`, { headers: { Referer: "https://flixlatam.com/" } });
  const data = html.match(/dataLink\s*=\s*(\[[\s\S]+?\]);/);
  if (!data) {
    log("sin dataLink");
    return [];
  }
  const challenge = (html.match(/LINK_CHALLENGE\s*=\s*'([^']+)'/) || [])[1] || "";
  const salt = (html.match(/LINK_SALT\s*=\s*'([^']+)'/) || [])[1] || "";
  const key = CryptoJS.SHA256(challenge + salt).toString(CryptoJS.enc.Hex);
  const items = JSON.parse(data[1]);
  const jobs = [];
  for (const it of items) {
    const lang = LANG[String(it.video_language || "").toUpperCase()];
    if (!lang) continue;
    const embeds = (it.sortedEmbeds || [])
      .filter((e) => !/download/i.test(e.servername || ""))
      .map((e) => ({ name: e.servername, url: decrypt(e.link, key) }))
      .filter((e) => /^https?:/.test(e.url) && isSupported(e.url))
      .sort((a, b) => hostRank(a.url) - hostRank(b.url))
      .slice(0, 2);
    for (const e of embeds) jobs.push({ lang, url: e.url });
  }
  const use = limitServers(jobs, 4);
  log("servidores", jobs.length, "usados", use.length);
  const results = await settle(use.map((j) => extract(j.url, `${base}/`)));
  return results
    .map((r, i) =>
      r
        ? makeStream(ctx, {
            lang: use[i].lang,
            source: "Embed69",
            server: r.server,
            providerId: "embed69",
            url: r.url,
            quality: r.quality,
            format: r.format,
            headers: r.headers,
          })
        : null
    )
    .filter(Boolean);
}

export const getStreams = defineProvider({ id: "embed69", kind: "tmdb", run });
