import { list, save, diff } from "./api.js";

// One per editor. Remember only the unacknowledged batch, in memory.
// A lost response is ambiguous. Check the same account and days before
// replaying a save or applying edits made while it was in flight.
export function autosaver() {
  let pending;
  return {
    async write(changes, bodies, accept) {
      let result;
      try {
        result = await save(changes);
      } catch (error) {
        if (!error.status || error.status >= 500) {
          pending = { changes, bodies, accept };
        }
        throw error;
      }
      accept(result);
    },

    async resume() {
      if (!pending) return;
      const { changes, bodies, accept } = pending;
      const dates = bodies.map((body) => body.date).sort();
      const rows = await list(changes[0].kind, {
        from: dates[0],
        to: dates.at(-1),
      });
      const byId = new Map(rows.map((row) => [row.id, row]));
      const current = changes.map(({ id }) => byId.get(id));
      if (
        current.every(
          (row, i) => (row?.version ?? 0) === (changes[i].version ?? 0),
        )
      ) {
        // Nothing committed. The caller can now save its latest draft.
        pending = undefined;
        return;
      }
      if (
        !current.every(
          (row, i) =>
            row?.version === (changes[i].version ?? 0) + 1 &&
            !diff(bodies[i], row.body).length,
        )
      ) {
        const error = new Error(
          "Changed in another tab. Copy your edits before reloading.",
        );
        error.status = 409;
        throw error;
      }
      pending = undefined;
      accept(current.map(({ version, updated }) => ({ version, updated })));
    },
  };
}
