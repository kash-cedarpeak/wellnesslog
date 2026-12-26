import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

// Node 24, npm ci && npm run build from v0.1.0-beta.4, per-file gzip level 9.
// Update this reference only after reviewing a published release.
const baseline = { js: 112048, css: 23216 };
const assets = readdirSync("dist", { recursive: true });
console.log("### Frontend size in gzip bytes");
console.log("| Assets | beta.4 | Current | Change |");
console.log("| --- | ---: | ---: | ---: |");
for (const [type, before] of Object.entries(baseline)) {
  const files = assets.filter((path) => path.endsWith("." + type));
  if (!files.length) throw new Error("Missing production ." + type + " assets");
  const bytes = files.reduce((total, path) =>
    total + gzipSync(readFileSync("dist/" + path), { level: 9 }).length, 0);
  const change = ((bytes / before - 1) * 100).toFixed(2);
  console.log(`| ${type} | ${before} | ${bytes} | ${change}% |`);
  if (bytes > before * 1.1) {
    console.error(`::warning::Compressed ${type} grew more than 10% since beta.4`);
  }
}
