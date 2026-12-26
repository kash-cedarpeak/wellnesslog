// Check tracked repository links offline. Network availability must not gate PRs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const read = (file) => readFileSync(file, "utf8");
const files = new Set(
  execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0"),
);
let count = 0;
for (const doc of files) {
  if (!doc.endsWith(".md")) continue;
  const text = read(doc).replace(/^```[^]*?^```.*$/gm, "");
  for (const [, href] of text.matchAll(/\]\(([^\s)]+)\)/g)) {
    if (/^(?:https?:|mailto:|\/)/i.test(href)) continue;
    const [relative, fragment] = href.split("#");
    const target = relative
      ? normalize(join(dirname(doc), decodeURIComponent(relative)))
      : doc;
    const directory = target.endsWith("/") ? target : target + "/";
    assert(
      files.has(target) || [...files].some((file) => file.startsWith(directory)),
      `${doc} links to missing file ${target}`,
    );
    if (fragment && target.endsWith(".md")) {
      const headings = [...read(target).matchAll(/^#{1,6} (.+)$/gm)].map(
        ([, title]) =>
          title
            .toLowerCase()
            .replace(/[^\p{L}\p{N}_ -]/gu, "")
            .replaceAll(" ", "-"),
      );
      assert(
        headings.includes(decodeURIComponent(fragment)),
        `${doc} links to missing heading ${href}`,
      );
    }
    count++;
  }
}
const form = "https://wellnesslog.fit/contact?topic=security";
for (const file of ["SECURITY.md", ".github/ISSUE_TEMPLATE/config.yml"]) {
  assert(read(file).includes(form), `Check security contact in ${file}`);
}
console.log(
  `Checked ${count} relative links and the security reporting route.`,
);
