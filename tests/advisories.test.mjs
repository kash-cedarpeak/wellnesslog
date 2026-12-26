import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

function report(t, matches, includeNpm = true) {
  const dir = mkdtempSync(join(tmpdir(), "wl-report-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, "source.json");
  const Results = [{ Type: "gomod", Packages: [{}], Vulnerabilities: matches }];
  if (includeNpm) Results.push({ Type: "npm", Packages: [{}] });
  writeFileSync(input, JSON.stringify({ SchemaVersion: 2, Results }));
  const run = spawnSync(process.execPath, ["scripts/advisories.mjs", "--out", dir, input], { encoding: "utf8" });
  return { ...run, read: ext => readFileSync(join(dir, "advisories." + ext), "utf8") };
}

const finding = {
  VulnerabilityID: "TEST-1", Severity: "LOW", PkgName: "sample", InstalledVersion: "1.0",
  FixedVersion: "1.1", Status: "fixed", Description: "omitted",
};

test("requires actual package coverage even with no matches", t => {
  assert.equal(report(t, []).status, 0);
  assert.match(report(t, [], false).stderr, /Incomplete Trivy package inventory/);
});

test("deduplicates matches and distinguishes upstream fixes from installed versions", t => {
  const run = report(t, [finding, finding]);
  assert.equal(run.status, 0);
  assert.equal(JSON.parse(run.read("json")).findings.length, 1);
  assert.match(run.read("md"), /1\.0 \| 1\.1/);
  assert.doesNotMatch(run.read("json"), /omitted/);
});

test("high and critical block even with no fix and retain a safe report", t => {
  for (const Severity of ["HIGH", "CRITICAL"]) {
    const run = report(t, [{ ...finding, Severity, FixedVersion: "", Status: "affected", PkgName: "|\n![x](https://invalid)" }]);
    assert.equal(run.status, 1);
    assert.match(run.read("md"), /None listed/);
    assert.doesNotMatch(run.read("md"), /!\[/);
  }
});
