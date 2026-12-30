// Compare notices to the actual Linux executable and installed upstream files.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const go = (...args) => execFileSync("go", args, { encoding: "utf8" }).trim();
const read = path => readFileSync(path, "utf8");
const compact = text => text.replace(/\s+/g, "");
const notices = compact(read("NOTICES.txt"));
const title = "WellnessLog Community License 1.0";
const license = read("LICENSE");
assert(license.startsWith(title + "\n") && notices.includes(compact(title)), "Missing Community terms");
const terms = license.replace(/\s+/g, " ");
for (const clause of [
  "No registration, application, fee or prior approval is required.",
  "Personal use.", "Public-benefit use.", "private, multi-user instance",
  "You may not commercialize the Software",
]) assert(terms.includes(clause), "Missing Community license condition: " + clause);
assert(notices.includes(compact("MIT License Copyright (c) 2026 WellnessLog contributors")), "Missing earlier application notice");
function check(path) {
  const terms = compact(read(path));
  assert(terms && notices.includes(terms), `Missing or outdated notice for ${path}`);
}
check(join(go("env", "GOROOT"), "LICENSE"));
const deps = [...go("version", "-m", "wellnesslog").matchAll(/^\s*dep\t([^\t]+)\t([^\t]+)\t/gm)];
assert(deps.length > 0, "Expected Go dependencies in wellnesslog");
for (const [, name, version] of deps) {
  const [current, dir] = go("list", "-mod=readonly", "-m", "-f", "{{.Version}}\t{{.Dir}}", name).split("\t");
  assert.equal(current, version, name);
  const files = readdirSync(dir).filter(f => /^(LICENSE|LICENCE|COPYING|NOTICE)(\..*)?$/i.test(f));
  assert(files.some(f => !/^NOTICE/i.test(f)), `Review license for ${name}`);
  for (const file of files) check(join(dir, file));
}

const frontend = read("dist/third-party-licenses.txt");
for (const name of ["svelte", "@lucide/svelte", "@zxing/library"]) {
  assert(frontend.includes(name), `Missing bundle license for ${name}`);
}
for (const font of ["dm-sans", "manrope"]) {
  const file = `${font}-license.txt`;
  assert.match(read(`public/${file}`), /SIL Open Font License, Version 1\.1/);
  assert.equal(read(`dist/${file}`), read(`public/${file}`));
}
console.log(`Verified notices for the Go runtime, ${deps.length} linked modules, UI bundle and fonts`);
