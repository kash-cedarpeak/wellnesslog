// TestPreviousExportWithClient supplies an isolated server and synthetic cookie.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { list, open, planImport, save, unpack } from "../src/api.js";
import { autosaver } from "../src/autosave.js";

const origin = process.argv[2];
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const cookie = "__Host-session=" + readFileSync(0, "utf8");
const send = globalThis.fetch;
globalThis.fetch = (path, options) => {
  assert.ok(path.startsWith("/api/"));
  return send(origin + path, {
    ...options,
    headers: { ...options.headers, cookie, origin },
    redirect: "error",
  });
};

// Exported with beta.4's unpack() from invented rows for all six categories.
const backup = JSON.parse(
  readFileSync(new URL("beta4-export.json", import.meta.url)),
);
await open();
const changes = planImport(backup, await list("export"));
assert.equal((await save(changes)).length, changes.length);
const rows = await list("export");
assert.throws(() => planImport(backup, rows), /empty journal/);
// The restored schedule supplies one new baseline, never a reconstructed intake.
const {regimenHistory, ...restored} = unpack(rows);
assert.equal(regimenHistory.length, 1);
assert.ok(Number.isFinite(Date.parse(regimenHistory[0].saved)));
assert.deepEqual(regimenHistory[0].plan, {
  start: backup.daily.start, end: "", repeat: "Paused",
  groups: [{title:"Morning", time:"07:00", items:[{name:"Sample",amount:"2 pills"}]}],
});
// Database order is independent of export order. Preserve all nested order.
for (const db of [backup, restored]) {
  for (const items of [db.templates, db.sessions, db.wellness]) {
    items.sort((a, b) => a.id.localeCompare(b.id));
  }
}
assert.deepEqual(restored, backup);

{
  // Lose a real HTTP success after PostgreSQL commits, then recover through
  // the list endpoint without repeating the write or changing unrelated rows.
  const server = globalThis.fetch;
  let posts = 0;
  globalThis.fetch = async (path, options) => {
    const response = await server(path, options);
    if (path === "/api/save") {
      posts++;
      assert.equal(response.status, 200);
      await response.arrayBuffer();
      throw new TypeError("interrupted after commit");
    }
    return response;
  };
  const changes = rows
    .filter((row) => row.kind === "activity")
    .map((row) => ({
      kind: row.kind,
      id: row.id,
      version: row.version,
      patch: [{ p: ["notes"], v: "patched " + row.id }],
    }));
  assert.equal(changes.length, 3);
  const expected = changes.map(({ id }) => ({
    ...rows.find((row) => row.kind === "activity" && row.id === id).body,
    notes: "patched " + id,
  }));
  const writer = autosaver();
  let acknowledgement;
  await assert.rejects(
    writer.write(changes, expected, (result) => {
      acknowledgement = result;
    }),
    /interrupted after commit/,
  );
  await writer.resume();
  assert.equal(posts, 1);
  assert.deepEqual(
    acknowledgement.map((item) => item.version),
    changes.map((row) => row.version + 1),
  );
  globalThis.fetch = server;
}
