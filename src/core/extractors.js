// Extractores de servidores de vídeo externos: reciben la URL del reproductor
// incrustado y devuelven { url, headers, quality } o null.

import CryptoJS from "crypto-js";
import { getText, request, origin, absolute, log, decodeHtml, HAS_TIMERS } from "./http.js";

// Desempaqueta código "eval(function(p,a,c,k,e,d)...)".
export function unpack(source) {
  const m = source.match(/}\s*\(\s*(['"])([\s\S]*?)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])([\s\S]*?)\5\.split\(\s*['"]\|['"]\s*\)/);
  if (!m) return null;
  let p = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
  const a = parseInt(m[3], 10);
  let c = parseInt(m[4], 10);
  const k = m[6].split("|");
  const enc = (n) => (n < a ? "" : enc(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
  const dict = {};
  while (c--) dict[enc(c)] = k[c] || enc(c);
  return p.replace(/\b\w+\b/g, (w) => (dict[w] !== undefined ? dict[w] : w));
}

function firstMedia(text) {
  const m3u8 = text.match(/https?:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/);
  if (m3u8) return m3u8[0];
  const mp4 = text.match(/https?:\/\/[^"'\s\\]+\.mp4[^"'\s\\]*/);
  return mp4 ? mp4[0] : null;
}

async function yourUpload(url, referer) {
  const html = await getText(url, { headers: { Referer: referer || "https://www.yourupload.com/" }, timeout: 6000 });
  const m = html.match(/og:video"\s+content="([^"]+)"/) || html.match(/file:\s*'([^']+\.mp4[^']*)'/);
  if (!m || !/^https?:\/\//.test(m[1]) || /novideo/i.test(m[1])) return null;
  return { url: m[1], headers: { Referer: "https://www.yourupload.com/" }, quality: "HD" };
}

async function mp4Upload(url) {
  const html = await getText(url, { headers: { Referer: "https://www.mp4upload.com/" }, timeout: 6000 });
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
    format: "m3u8",
  };
}

// VidHide, StreamWish y familia: el enlace va dentro de código empaquetado.
// Algunos dominios de StreamWish solo devuelven un cargador ("Loading...") que
// redirige con código ofuscado: en ese caso se prueba el mismo vídeo en
// espejos que sí sirven la página completa.
const WISH_MIRRORS = ["swdyu.com", "playerwish.com", "embedwish.com"];

// Página del reproductor y dirección final (tras redirecciones).
async function packedPage(url, referer) {
  const res = await request(url, { headers: { Referer: referer || origin(url) + "/" }, timeout: 6000 });
  const html = await res.text();
  const finalUrl = res.url || url;
  const jump = html.length < 2000 && html.match(/location\.(?:replace|href)\s*[=(]\s*['"]([^'"]+)['"]/);
  if (jump) return { html: await getText(absolute(finalUrl, jump[1]), { headers: { Referer: finalUrl }, timeout: 6000 }), url: finalUrl };
  return { html, url: finalUrl };
}

// VidHide nuevo (vidhigh-play y espejos): la página es solo un cargador. El
// vídeo se pide a /api/stream/tracking con el identificador cifrado (AES-CBC;
// clave = caracteres fijos + día actual, IV = caracteres fijos + dominio) y la
// respuesta llega cifrada igual en la cabecera "x-tracking".
const VH_KEY_CHARS = ["𝕊", "𝔼", "𝕮", "𝚁", "𝔼", "𝚃", "𝓚", "𝓔", "𝓨", "𝟙", "𝟚", "𝟛"];
const VH_SALT_CHARS = ["🔐", "🗝️", "🔑", "🚪", "🛡️", "⚡"];

function vhHex(chars) {
  return chars.map((c) => c.codePointAt(0).toString(16)).join("");
}

function vhKeyIv(host) {
  const key = (vhHex(VH_KEY_CHARS) + Math.floor(Date.now() / 864e5).toString(16)).slice(0, 32).padEnd(32, "0");
  const hostHex = CryptoJS.enc.Utf8.parse(host).toString(CryptoJS.enc.Hex);
  const iv = (vhHex(VH_SALT_CHARS) + hostHex).slice(0, 32).padEnd(32, "0");
  return { key: CryptoJS.enc.Hex.parse(key), iv: CryptoJS.enc.Hex.parse(iv) };
}

async function vidhigh(pageUrl) {
  const host = (pageUrl.match(/^https?:\/\/([^/?#]+)/) || [])[1];
  const slug = pageUrl.split(/[?#]/)[0].split("/").filter(Boolean).pop();
  if (!host || !slug) return null;
  const { key, iv } = vhKeyIv(host);
  const c = CryptoJS.AES.encrypt(slug, key, { iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }).ciphertext.toString(CryptoJS.enc.Hex);
  const res = await request(`https://${host}/api/stream/tracking?c=${c}&transport=body`, {
    headers: { Referer: pageUrl, Accept: "application/json, text/plain, */*" },
    timeout: 6000,
  });
  let enc = res.headers && res.headers.get ? res.headers.get("x-tracking") : null;
  if (!enc) {
    try {
      enc = (JSON.parse(await res.text()) || {}).tracking;
    } catch (_) {}
  }
  if (!enc) return null;
  const plain = CryptoJS.AES.decrypt({ ciphertext: CryptoJS.enc.Hex.parse(enc) }, key, { iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }).toString(CryptoJS.enc.Utf8);
  const data = JSON.parse(plain);
  const stream = data.stream || {};
  const media = stream.hls || (stream.sources && stream.sources[0] && stream.sources[0].file) || stream.file;
  if (!media) return null;
  return { url: media, headers: { Referer: `https://${host}/`, Origin: `https://${host}` }, quality: "1080p", format: "m3u8" };
}

async function packedPlayer(url, referer) {
  let page = await packedPage(url, referer).catch(() => ({ html: "", url }));
  let pageUrl = page.url;
  let html = page.html;
  // Cargador vacío del VidHide nuevo: se usa su API.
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
    // Sin temporizadores (Nuvio TV) una conexión colgada no se corta: un solo espejo.
    for (const host of id ? (HAS_TIMERS ? WISH_MIRRORS : WISH_MIRRORS.slice(0, 1)) : []) {
      const alt = `https://${host}/e/${id}`;
      const page = await getText(alt, { headers: { Referer: alt }, timeout: 6000 }).catch(() => "");
      if (page.indexOf("eval(function(p,a,c,k,e,d)") >= 0) {
        html = page;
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
  // Prioriza los enlaces HLS completos.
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

// Voe: la página trae un bloque JSON cifrado (ROT13 + base64 + desplazamiento).
// Si la página pide resolver un desafío (Altcha), se descarta: es lento.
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
    const res = await request(current, { headers: { Referer: i === 0 && referer ? referer : current }, timeout: 6000 });
    if (!res.ok) return null;
    html = await res.text();
    if (res.url) current = res.url;
    const jump = html.length < 4000 && html.match(/window\.location\.href\s*=\s*['"]([^'"]+)['"]/i);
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
    } catch (_) {}
    let data = enc ? voeDecode(enc) : null;
    if (!data && enc && block[2]) {
      const loader = await getText(absolute(current, block[2]), { headers: { Referer: current }, timeout: 5000 }).catch(() => "");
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
  const html = await getText(embed, { headers: { Referer: referer || embed }, timeout: 6000 });
  const m = html.match(/sources\s*:\s*\[\s*["']([^"']+)["']/);
  if (!m || !/^https?:\/\//.test(m[1])) return null;
  return { url: m[1], headers: { Referer: origin(embed) + "/" }, quality: "HD", format: /\.mp4/.test(m[1]) ? "mp4" : "m3u8" };
}

// Enlaces de descarga o de otra página del mismo servidor -> reproductor.
export function normalizeUrl(url) {
  let u = String(url || "").trim();
  if (u.startsWith("//")) u = "https:" + u;
  // Voe: ".../ID/download" -> "/e/ID".
  u = u.replace(/^(https?:\/\/[^/]*voe[^/]*\/)(?:e\/)?([a-z0-9]+)\/download.*$/i, "$1e/$2");
  // VidMoly: "/dl/ID" -> "/embed-ID.html".
  u = u.replace(/^https?:\/\/[^/]*vidmoly[^/]*\/dl\/([a-z0-9]+).*$/i, "https://vidmoly.to/embed-$1.html");
  // Esprinahy (familia VidHide): "/d/ID" -> "/f/ID".
  u = u.replace(/^(https?:\/\/[^/]*esprinahy[^/]*)\/d\//i, "$1/f/");
  // Dood y espejos: "/d/ID" -> "/e/ID".
  u = u.replace(/^(https?:\/\/[^/]*(?:dood|dsvplay|playmogo|myvidplay|d000d|do7go)[^/]*)\/d\//i, "$1/e/");
  return u;
}

// vimeos.net (red de Cuevana, CineCalidad y Fanpelis). La página primero se
// envía a sí misma un formulario oculto; la respuesta trae la lista HLS y una
// credencial que hay que mandar en la cabecera X-XVS-Playback.
async function vimeos(url, referer) {
  const embedOrigin = origin(url);
  let html = await getText(url, { headers: { Referer: referer || embedOrigin + "/" }, timeout: 7000 });
  const form = html.match(/<form[^>]+id="playback"[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/i);
  if (form) {
    const fields = [];
    const re = /<input[^>]+name="([^"]+)"[^>]*value="([^"]*)"/g;
    let m;
    while ((m = re.exec(form[2]))) fields.push(encodeURIComponent(m[1]) + "=" + encodeURIComponent(decodeHtml(m[2])));
    html = await getText(absolute(url, decodeHtml(form[1])), {
      method: "POST",
      headers: { Referer: url, Origin: embedOrigin, "Content-Type": "application/x-www-form-urlencoded" },
      body: fields.join("&"),
      timeout: 7000,
    });
  }
  const grant = html.match(/"pgRuntimeGrant"\s*:\s*\{\s*"credential"\s*:\s*"([0-9a-f]{64})"\s*,\s*"url"\s*:\s*"([^"]+)"/);
  if (grant) {
    const media = grant[2].replace(/\\\//g, "/");
    return {
      url: media,
      headers: { Referer: embedOrigin + "/", Origin: embedOrigin, "X-XVS-Playback": grant[1] },
      quality: "1080p",
      format: "m3u8",
    };
  }
  // Variante antigua: código empaquetado con "file:".
  const i = html.indexOf("eval(function(p,a,c,k,e,d)");
  const text = i >= 0 ? unpack(html.slice(i)) || html : html;
  const file = (text.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/) || [])[1];
  if (!file) return null;
  return { url: file, headers: { Referer: embedOrigin + "/", Origin: embedOrigin }, quality: "1080p", format: "m3u8" };
}

// videoapp.zip: una página con el reproductor de vimeos dentro.
async function videoapp(url) {
  const html = await getText(url, { headers: { Referer: "https://videoapp.zip/" }, timeout: 7000 });
  const frame = (html.match(/<iframe[^>]+id="frame"[^>]+src="([^"]+)"/i) || html.match(/<iframe[^>]+src="([^"]*vimeos[^"]+)"/i) || [])[1];
  if (!frame) return null;
  const res = await vimeos(decodeHtml(frame), url);
  if (res) res.server = "Vimeos";
  return res;
}

// MixDrop: código empaquetado con "MDCore.wurl".
async function mixdrop(url) {
  const embed = url.replace(/\/(?:f|emb)\//, "/e/").replace(/^(https?:\/\/[^/]+\/e\/[^/?#]+).*$/i, "$1");
  const html = await getText(embed, { headers: { Referer: embed }, timeout: 7000 });
  const i = html.indexOf("eval(function(p,a,c,k,e,d)");
  const text = i >= 0 ? unpack(html.slice(i)) || html : html;
  const m = text.match(/wurl\s*=\s*"([^"]+)"/);
  if (!m) return null;
  const src = m[1].startsWith("//") ? "https:" + m[1] : m[1];
  return { url: src, headers: { Referer: origin(embed) + "/" }, quality: "HD", format: "mp4" };
}

// DoodStream y espejos: /pass_md5/ devuelve el prefijo del vídeo.
async function dood(url) {
  const embed = url.replace(/\/d\//, "/e/");
  const res = await request(embed, { headers: { Referer: embed }, timeout: 7000 });
  if (!res.ok) return null;
  const html = await res.text();
  const finalUrl = res.url || embed;
  const md5 = (html.match(/\/pass_md5\/[^'"\s<]+/) || [])[0];
  if (!md5) return null;
  const base = origin(finalUrl);
  const prefix = (await getText(base + md5, { headers: { Referer: finalUrl }, timeout: 6000 })).trim();
  if (!/^https?:/.test(prefix)) return null;
  const token = (html.match(/[?&]token=([A-Za-z0-9_-]+)/) || [])[1] || md5.split("/").pop();
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let rnd = "";
  for (let k = 0; k < 10; k++) rnd += abc[Math.floor(Math.random() * abc.length)];
  return {
    url: `${prefix}${rnd}?token=${token}&expiry=${Date.now()}`,
    headers: { Referer: base + "/" },
    quality: "HD",
    format: "mp4",
  };
}

// VidMoly: lista HLS en "sources: [{file: ...}]".
async function vidmoly(url, referer) {
  const embed = normalizeUrl(url);
  const html = await getText(embed, { headers: { Referer: referer || "https://vidmoly.to/" }, timeout: 7000 });
  const m = html.match(/sources\s*:\s*\[\s*\{\s*file\s*:\s*["']([^"']+)["']/) || html.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/);
  if (!m) return null;
  return { url: m[1], headers: { Referer: "https://vidmoly.to/", Origin: "https://vidmoly.to" }, quality: "HD", format: "m3u8" };
}

// nupload: "iframe/?url=..." lleva dentro el enlace real; "watch/..." es su
// propio reproductor o remite a otro servidor.
async function nupload(url, referer) {
  const nested = (url.match(/[?&]url=([^&]+)/) || [])[1];
  if (nested) return extract(decodeURIComponent(nested), referer);
  const html = await getText(url, { headers: { Referer: referer || origin(url) + "/" }, timeout: 7000 });
  // Reproductor propio (jwplayer): la URL va como lista de números en base64.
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

// StayOnline (CB01): una llamada devuelve el enlace real (MixDrop, etc.).
async function stayonline(url, referer) {
  const id = (url.match(/\/[le]\/([A-Za-z0-9]+)/) || [])[1];
  if (!id) return null;
  const text = await getText("https://stayonline.pro/ajax/linkEmbedView.php", {
    method: "POST",
    headers: {
      Referer: "https://stayonline.pro/",
      "X-Requested-With": "XMLHttpRequest",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: `id=${id}&ref=`,
    timeout: 7000,
  });
  let target = null;
  try {
    const j = JSON.parse(text);
    target = j && j.data && j.data.value;
  } catch (_) {}
  if (!target || /stayonline/.test(target)) return null;
  const res = await extract(target, referer);
  return res;
}

// VixCloud (StreamingCommunity, AnimeUnity): la lista HLS se arma con el ID
// del vídeo y el token de "window.masterPlaylist".
export async function vixcloud(url, referer) {
  const html = await getText(url, { headers: { Referer: referer || origin(url) + "/" }, timeout: 8000 });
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

const PACKED = /(vidhigh|vidhide|ryderjet|callistanise|filelions|streamwish|swdyu|wishembed|strwish|playerwish|dhcplay|hlswish|mivalyo|dinisglows|vidhidepro|vidhidevip|cdnwish|hglink|morencius|esprinahy|lulustream|luluvdo|lulu\.st|supervideo|streamhg|davioad|dumbalag)/i;

const HOSTS = [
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
  { re: PACKED, name: "VidHide", fn: packedPlayer },
];

// Nombre visible del servidor según el dominio.
function prettyName(url, fallback) {
  const map = [
        [/lulu/i, "Lulustream"],
    [/streamwish|hglink|swdyu|wish|hlswish|dhcplay|strwish/i, "StreamWish"],
    [/supervideo/i, "SuperVideo"],
    [/esprinahy/i, "Esprinahy"],
  ];
  for (const [re, n] of map) if (re.test(url)) return n;
  return fallback;
}

// Orden de preferencia: primero los más fiables.
export function hostRank(url) {
  const order = ["Vimeos", "VidHide", "StreamWish", "Filemoon", "Voe", "VixCloud", "YourUpload", "MP4Upload", "VidMoly", "Nupload", "MixDrop", "Dood", "Uqload", "Zilla"];
  const name = hostName(url);
  const i = order.indexOf(name);
  return i < 0 ? 99 : i;
}

export function hostName(url) {
  const h = HOSTS.find((x) => x.re.test(url));
  return h ? (h.fn === packedPlayer ? prettyName(url, h.name) : h.name) : null;
}

export function isSupported(url) {
  return !!hostName(url);
}

export async function extract(rawUrl, referer) {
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
