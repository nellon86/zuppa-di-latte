// Revisa los dominios de domains.json y los actualiza.
//
//   node tools/check-domains.mjs [ids separados por comas]
//
// Para cada web:
//  1. Abre cada dominio conocido siguiendo las redirecciones y comprueba que
//     la página es la web correcta (expresión "marker").
//  2. Busca dominios nuevos: adonde redirige el dominio conocido, el que usa
//     Streamflix Reborn (si STREAMFLIX_DIR apunta a su código) y, si ninguno
//     funciona, el mismo nombre con otras terminaciones (.lol, .site...).
//  3. Reglas: un dominio nuevo verificado se añade. Si el anterior también
//     funciona (sin redirigir), queda como alternativa; si solo redirige, el
//     nuevo pasa a ser el principal y el anterior queda de alternativa; si el
//     anterior está muerto (no conecta, aparcado, 404), se quita.
//     Las webs que bloquean la comprobación (Cloudflare) no se tocan: se avisa.
//
// Escribe domains.json y tests/domain-report.json ({ changed, problems, markdown }).

import fs from "node:fs";
import path from "node:path";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const TLDS = ["com", "net", "org", "co", "to", "cc", "sx", "lol", "homes", "love", "site", "day", "fun", "one", "online", "pro", "life", "live", "club", "ws", "bz", "cv", "cx", "ac", "uno", "win", "top", "xyz", "icu", "cam", "bond", "autos", "buzz", "store", "tv", "in", "is", "me"];

const only = process.argv[2] ? process.argv[2].split(",").map((s) => s.trim()).filter(Boolean) : null;
const file = "domains.json";
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const streamflixDir = process.env.STREAMFLIX_DIR || "";

function originOf(url) {
  const m = String(url).match(/^(https?:\/\/[^/?#]+)/i);
  return m ? m[1].toLowerCase() : "";
}

async function probe(base, site) {
  const url = base + (site.path || "/");
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(url, { headers: Object.assign({ "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9,it;q=0.8" }, site.headers || {}), redirect: "follow", signal: ctl.signal });
    const text = await res.text();
    const final = originOf(res.url || url);
    const cloudflare = !!(res.headers.get("cf-ray") || /cloudflare|ddos-guard/i.test(res.headers.get("server") || ""));
    const ok = res.ok && new RegExp(site.marker, "i").test(text);
    // Muerta solo si es seguro: 404/410 o una página que no es la web
    // (dominio aparcado). Un 403/429/5xx (sobre todo de Cloudflare) es que no
    // deja comprobarlo desde GitHub: estado desconocido, no se toca.
    const dead = !ok && (res.status === 404 || res.status === 410 || (res.ok && !cloudflare) || (res.ok && cloudflare && !/Just a moment|cf-chl/i.test(text.slice(0, 5000))));
    const blocked = !ok && !dead;
    const state = ok ? "ok" : dead ? (res.ok ? "otra web o aparcado" : `HTTP ${res.status}`) : `no se puede comprobar (HTTP ${res.status}${cloudflare ? ", Cloudflare" : ""})`;
    return { base, final, status: res.status, ok, blocked, dead, state, redirected: final !== originOf(base) };
  } catch (e) {
    const code = e.name === "AbortError" ? "tiempo" : (e.cause && e.cause.code) || e.message;
    // Sin DNS o conexión rechazada = muerta; un tiempo agotado = desconocido.
    const dead = /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|CERT|ERR_TLS/i.test(String(code));
    return { base, final: "", status: 0, ok: false, blocked: !dead, dead, state: "no conecta (" + code + ")" };
  } finally {
    clearTimeout(t);
  }
}

// Dominio que usa Streamflix Reborn para esa web.
function streamflixDomain(site) {
  if (!streamflixDir || !site.streamflix) return null;
  const f = path.join(streamflixDir, site.streamflix.file);
  if (!fs.existsSync(f)) return null;
  const src = fs.readFileSync(f, "utf8");
  const re = new RegExp(`\\b${site.streamflix.var}\\b[^=\\n]*=\\s*"([^"$]+)"`);
  const m = src.match(re);
  if (!m) return null;
  const v = m[1].trim().replace(/\/+$/, "");
  return /^https?:\/\//.test(v) ? v.toLowerCase() : "https://" + v.toLowerCase();
}

function stems(domains) {
  const out = new Set();
  for (const d of domains) {
    const host = originOf(d).replace(/^https?:\/\//, "").split(".");
    if (host.length >= 2) out.add(host[host.length - 2]);
  }
  return [...out];
}

const report = [];
const changed = [];
let problems = false;

for (const [id, site] of Object.entries(data.sites)) {
  if (only && !only.includes(id)) continue;
  const before = site.domains.slice();
  const lines = [];
  const checks = [];
  for (const d of before) {
    const r = await probe(d, site);
    checks.push(r);
    lines.push(`- \`${d}\` → ${r.state}${r.redirected && r.final ? ` (redirige a \`${r.final}\`)` : ""}`);
  }
  // Candidatos nuevos: redirecciones verificadas y el dominio de Streamflix Reborn.
  const known = new Set(before.map(originOf));
  const found = [];
  for (const r of checks) if (r.ok && r.redirected && r.final && !known.has(r.final)) found.push(r.final);
  const sfx = streamflixDomain(site);
  if (sfx && !known.has(originOf(sfx)) && !found.includes(originOf(sfx))) {
    const r = await probe(sfx, site);
    lines.push(`- Streamflix Reborn usa \`${sfx}\` → ${r.state}${r.redirected && r.final ? ` (redirige a \`${r.final}\`)` : ""}`);
    if (r.ok && !known.has(r.final) && !found.includes(r.final)) found.push(r.final);
  }
  const anyOk = checks.some((r) => r.ok) || found.length;
  const anyBlocked = checks.some((r) => r.blocked);
  // Solo si todos los dominios conocidos están muertos de verdad: probar el
  // mismo nombre con otras terminaciones.
  if (!anyOk && checks.every((r) => r.dead)) {
    const tried = [];
    for (const stem of stems(before)) {
      for (const tld of TLDS) {
        for (const host of [`${stem}.${tld}`, `www.${stem}.${tld}`]) {
          const cand = `https://${host}`;
          if (known.has(cand)) continue;
          const r = await probe(cand, site);
          tried.push(cand);
          if (r.ok && !known.has(r.final) && !found.includes(r.final)) found.push(r.final);
          if (r.ok || !r.dead) break; // con o sin "www." es la misma web
        }
        if (found.length) break;
      }
      if (found.length) break;
    }
    lines.push(`- Probadas ${tried.length} terminaciones: ${found.length ? "encontrado " + found.map((f) => "`" + f + "`").join(", ") : "ninguna funciona"}`);
  }

  // Nueva lista: dominios que funcionan directamente, luego los nuevos, y al
  // final los que solo redirigen. Los bloqueados se conservan; los muertos se
  // quitan solo si queda alguno que funcione.
  const direct = checks.filter((r) => r.ok && !r.redirected).map((r) => r.base);
  const redirecting = checks.filter((r) => r.ok && r.redirected).map((r) => r.base);
  const keepUnknown = checks.filter((r) => r.blocked).map((r) => r.base);
  const working = direct.length + found.length + redirecting.length > 0;
  let next;
  if (direct.length) next = [...direct, ...found, ...redirecting, ...keepUnknown];
  else if (found.length) next = [...found, ...redirecting, ...keepUnknown];
  else next = [...redirecting, ...keepUnknown];
  if (!working || !next.length) next = before.slice(); // sin alternativa: no se toca
  next = [...new Set(next)];

  const status = working
    ? found.length ? "🆕 dominio nuevo" : "✅ funciona"
    : checks.every((r) => r.blocked) ? "⚠️ no se puede comprobar desde GitHub (bloqueo)" : "❌ ninguna dirección funciona";
  // Aviso si no funciona ninguna dirección y alguna está muerta de verdad.
  if (!working && checks.some((r) => r.dead)) problems = true;
  if (JSON.stringify(next) !== JSON.stringify(before)) {
    site.domains = next;
    changed.push(id);
    lines.push(`- **Cambio**: ${before.join(", ")} → **${next.join(", ")}**`);
  }
  report.push(`### ${id} — ${status}\n${lines.join("\n")}`);
  console.log(`${id}: ${status}${changed.includes(id) ? " · " + next.join(", ") : ""}`);
}

fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
fs.mkdirSync("tests", { recursive: true });
const markdown = `## Revisión de dominios (${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC)\n\n${report.join("\n\n")}\n`;
fs.writeFileSync("tests/domain-report.json", JSON.stringify({ changed, problems, markdown }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
console.log(`\ncambiados: ${changed.join(", ") || "ninguno"} · problemas: ${problems}`);
