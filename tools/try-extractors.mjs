// Prueba los extractores contra enlaces reales: node tools/try-extractors.mjs archivo.json
import fs from "node:fs";
import { extract } from "../src/core/extractors.js";
const samples = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
for (const [k, url] of Object.entries(samples)) {
  const t0 = Date.now();
  const r = await extract(url).catch((e) => ({ err: e.message }));
  let check = "";
  if (r && r.url) {
    try {
      const res = await fetch(r.url, { headers: Object.assign({ "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", Range: "bytes=0-2047" }, r.headers) });
      const buf = Buffer.from(await res.arrayBuffer());
      check = `${res.status} ${buf.slice(0, 7).toString("latin1").replace(/[^\x20-\x7e]/g, ".")}`;
    } catch (e) {
      check = "fetch " + e.message;
    }
  }
  console.log(`${k.padEnd(20)} ${((Date.now() - t0) / 1000).toFixed(1)}s ${r ? (r.err ? "ERR " + r.err : (r.server || "") + " " + r.url.slice(0, 90)) : "null"}  ${check}`);
}
