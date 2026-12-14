// Tras check-domains y las pruebas: deshace el cambio de dominio de una web
// si su scraper no encuentra ninguna fuente con el dominio nuevo, y prepara
// el texto de la incidencia.
//
// Las webs que bloquean a los servidores de GitHub no se pueden probar desde
// aquí: su cambio se acepta con la verificación de la página (marker).

import fs from "node:fs";
import { execSync } from "node:child_process";

const SCRAPER = { moviemaster: "cinehax" };
const NOT_TESTABLE_FROM_CI = new Set(["cine24h", "animeunity"]);

const report = JSON.parse(fs.readFileSync("tests/domain-report.json", "utf8"));
const rows = fs.existsSync("tests/last-report.json") ? JSON.parse(fs.readFileSync("tests/last-report.json", "utf8")) : [];
const current = JSON.parse(fs.readFileSync("domains.json", "utf8"));
let previous = null;
try {
  previous = JSON.parse(execSync("git show HEAD:domains.json", { encoding: "utf8" }));
} catch (_) {}

const notes = [];
const kept = [];
for (const id of report.changed) {
  const scraper = SCRAPER[id] || id;
  const mine = rows.filter((r) => r.provider === scraper);
  const found = mine.reduce((n, r) => n + r.n, 0);
  if (NOT_TESTABLE_FROM_CI.has(id) || !mine.length || found > 0) {
    kept.push(id);
    notes.push(`- ${id}: cambio guardado${NOT_TESTABLE_FROM_CI.has(id) ? " (la web bloquea a GitHub: solo se comprobó la página)" : ` (${found} fuentes en las pruebas)`}.`);
  } else if (previous && previous.sites[id]) {
    current.sites[id].domains = previous.sites[id].domains;
    report.problems = true;
    notes.push(`- ❌ ${id}: con el dominio nuevo el scraper no encuentra fuentes; se deja el anterior. Puede que la web haya cambiado su HTML.`);
  }
}
fs.writeFileSync("domains.json", JSON.stringify(current, null, 2) + "\n");
report.kept = kept;
if (notes.length) report.markdown += `\n### Pruebas de los scrapers cambiados\n${notes.join("\n")}\n`;
fs.writeFileSync("tests/domain-report.json", JSON.stringify(report, null, 2));
fs.writeFileSync("tests/domain-report.md", report.markdown);
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `problems=${report.problems}\nkept=${kept.join(",")}\n`);
}
console.log(report.markdown);
