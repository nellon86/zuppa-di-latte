// Empaqueta cada scraper en un único archivo para Nuvio y genera manifest.json.
import { build } from "esbuild";
import fs from "node:fs";

const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version || "1.0.0";
const banner = "// Generado desde src/ con tools/build.mjs. No editar a mano.\n";
const list = JSON.parse(fs.readFileSync("tools/providers.json", "utf8"));
fs.mkdirSync("providers", { recursive: true });

for (const p of list) {
  await build({
    entryPoints: [`src/providers/${p.id}.js`],
    outfile: `providers/${p.id}.js`,
    bundle: true,
    format: "cjs",
    platform: "neutral",
    target: "es2020",
    external: ["crypto-js", "cheerio-without-node-native"],
    banner: { js: banner },
    legalComments: "none",
    logLevel: "warning",
  });
}

const manifest = {
  name: "Zuppa di latte (ES · IT)",
  version,
  description: "Películas, series y anime en español (castellano, latino, VOSE) e italiano (ITA, SUB ITA), con la bandera del idioma en cada enlace.",
  author: "nellon86",
  scrapers: list.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    version,
    author: "nellon86",
    // "anime": tipo de las fichas de algunos catálogos; sin él Nuvio no lanza el scraper.
    supportedTypes: p.types || ["movie", "tv", "anime"],
    filename: `providers/${p.id}.js`,
    enabled: true,
    hasSettings: false,
    logo: p.logo,
    contentLanguage: p.lang,
    formats: ["m3u8", "mp4"],
  })),
};
fs.writeFileSync("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log("ok manifest.json", list.length, "scrapers");
