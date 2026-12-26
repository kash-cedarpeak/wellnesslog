// Keep raw scanner metadata, filenames and vendor descriptions out of GitHub summaries.
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values: { out }, positionals: reports } = parseArgs({
  options: { out: { type: "string" } }, allowPositionals: true,
});
if (!out || !reports.length) throw Error("Supply --out DIR and Trivy JSON files");

const rows = new Map();
const scopes = [];
for (const path of reports) {
  const scope = path.split("/").at(-1).replace(/\.json$/, "");
  const required = {
    source: ["gomod", "npm"], build: ["gomod", "npm"],
    runtime: ["gobinary"], image: ["gobinary", "debian"],
  }[scope];
  const report = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(required) || report.SchemaVersion !== 2 ||
      !required.every(type => report.Results.some(r => r.Type === type && r.Packages?.length))) {
    throw Error("Incomplete Trivy package inventory for " + scope);
  }
  scopes.push(scope);
  for (const target of report.Results) {
    for (const v of target.Vulnerabilities ?? []) {
      // An image may contain more than one inventory listing the same dependency.
      const { VulnerabilityID: id, Severity: severity, PkgName: name,
        InstalledVersion: version, FixedVersion: fix = "", Status: status = "unknown" } = v;
      const row = { scope, id, severity, name, version, fix, status };
      if (Object.values(row).some(field => typeof field !== "string") || !id || !severity || !name || !version)
        throw Error("Incomplete Trivy finding");
      rows.set(JSON.stringify(row), row);
    }
  }
}
const findings = Array.from(rows.values());
const blocks = row => ["CRITICAL", "HIGH"].includes(row.severity);
const blocking = findings.filter(blocks).length;
const safe = str => str.replace(/[^a-zA-Z0-9./_+:,~ -]/g, "?").slice(0, 120);
const lines = [
  "### Trivy · " + scopes.join(", "),
  "", findings.length + " advisory matches, including " + blocking + " high or critical.",
  "", "A listed fix is available upstream. A match alone does not establish exposure.",
  "",
];
if (findings.length) {
  lines.push("| Scope | Advisory | Severity | Package | Installed | Upstream fix |", "|---|---|---|---|---|---|");
  for (const row of findings.sort((a,b) => Number(blocks(b)) - Number(blocks(a))).slice(0, 80)) {
    const fields = [row.scope, row.id, row.severity, row.name, row.version, row.fix || "None listed (" + row.status + ")"];
    lines.push("| " + fields.map(safe).join(" | ") + " |");
  }
  if (findings.length > 80) lines.push("", "Showing 80 rows. See the JSON report for the full list.");
}
writeFileSync(out + "/advisories.json", JSON.stringify({ scopes, findings }, null, 2) + "\n");
writeFileSync(out + "/advisories.md", lines.join("\n") + "\n");
if (blocking) process.exitCode = 1;
