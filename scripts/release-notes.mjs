// Draft text for human review. A passing candidate is not a signed distribution.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const [previous, version, dir] = process.argv.slice(2);
const initial = previous === "initial";
for (const tag of initial ? [version] : [previous, version]) assert.match(tag, /^v\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/);
assert.notEqual(previous, version);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const rev = git("rev-parse", "HEAD");
if (initial) assert.equal(git("tag", "-l", "v*"), "");
else git("merge-base", "--is-ancestor", "refs/tags/" + previous, rev);
const read = file => JSON.parse(readFileSync(dir + "/" + file, "utf8"));
const { scopes, findings } = read("advisories.json");
assert.deepEqual([...scopes].sort(), ["build", "image", "runtime"]);
assert(Array.isArray(findings));
const clean = value => value.replace(/[^a-zA-Z0-9_. +,/:~-]/g, " ").trim().slice(0, 160);
const lines = [initial ? "## First release" : "## Changes since " + previous, ""];
const changes = git("log", "--reverse", "--first-parent", "--format=%s%x1f%b%x1e", initial ? "HEAD" : previous+"..HEAD");
for (const line of changes.split("\x1e")) {
  const [subject, body] = line.trim().split("\x1f");
  if (!subject) continue;
  const pr = subject.match(/^Merge pull request #(\d+) /);
  const title = pr ? (body || "").split("\n")[0] : subject;
  lines.push("- " + (title.includes("@") ? "Review commit title" : clean(title) || "Reviewed change") + (pr ? " (#"+pr[1]+")" : ""));
}
if (lines.length === 2) lines.push("No new commits since the previous tag.");
lines.push("", "## Security", "");
const runtime = read("wellnesslog-" + version + "-runtime.cdx.json");
assert.equal(runtime.bomFormat, "CycloneDX");
const dependency = runtime.components.find(c => c.name === "golang.org/x/sys");
if (previous === "v0.1.0-beta.4" && dependency?.version === "v0.44.0") {
  lines.push("- Updated golang.org/x/sys from v0.20.0 to v0.44.0 for [CVE-2026-39824](https://pkg.go.dev/vuln/GO-2026-5024). The affected Windows package was excluded from the Linux build.");
}
if (!findings.length) lines.push("- No known advisory matches in the three candidate inventories at scan time.");
const groups = new Map();
for (const {id, name, severity, version: installed, fix, scope} of findings) {
  assert(scopes.includes(scope));
  const description = [id, severity, name, installed, fix ? "upstream fix " + fix : "no upstream fix listed"].map(clean).join(" · ");
  if (!groups.has(description)) groups.set(description, new Set());
  groups.get(description).add(scope);
}
for (const [description, affected] of groups) lines.push("- "+description+" ("+[...affected].join(", ")+")");
lines.push("", "Review [published advisories](https://github.com/kash-cedarpeak/wellnesslog/blob/" + rev + "/SECURITY.md#published-dependency-advisories) for exposure and mitigation. Matches alone do not establish exposure.",
  "", "## Upgrade", "", "Back up the database before upgrading. Check the archive signature and image digest. Follow the [release guide](https://github.com/kash-cedarpeak/wellnesslog/blob/" + rev + "/docs/releases.md).",
  "", "Candidate commit `"+rev+"`.");
console.log(lines.join("\n"));
