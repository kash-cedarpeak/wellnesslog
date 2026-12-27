import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { request, download } from "../../src/api.js";
import OuraPreview from "../../src/OuraPreview.svelte";
import OuraIntegration from "../../src/OuraIntegration.svelte";
import { beginOura, finishOura, ouraSummary } from "../../src/oura.js";

vi.mock("../../src/api.js", () => ({ request: vi.fn(), download: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function open(view = null) {
  const props = { close: vi.fn(), clear: vi.fn(), start: vi.fn(), busy: false, error: "", view };
  render(OuraPreview, props);
  return props;
}
function manage(link, extra = {}) {
  const props = { link, removed: vi.fn(), reload: vi.fn(), connect: vi.fn(), home: vi.fn(),
    preview: vi.fn(), hasReport: false, busy: false, message: "", ...extra };
  render(OuraIntegration, props);
  return props;
}
const click = (label) => fireEvent.click(screen.getByText(label));

test("the preview waits for a deliberate click and both actions protect unsaved edits", async () => {
  const {start} = open();
  expect(start).not.toHaveBeenCalled();
  await click("Continue to Oura");
  expect(start).toHaveBeenCalledOnce();
  for (const sync of [true, false]) {
    expect(await beginOura(request, async () => false, sync)).toMatch(/pending edits/);
  }
  expect(request).not.toHaveBeenCalled();
});

test("cancellation never exchanges a code and a foreign redirect is refused", async () => {
  expect((await finishOura(request, true, vi.fn())).message).toMatch(/cancelled/);
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValue({ url: "https://developer.ouraring.com.invalid/authorize?" });
  expect(await beginOura(request, async () => true, false)).toMatch(/Could not start/);
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/start", {});
});

test("the return reads once, distinguishes empty and denied, and adds confirmed naps", async () => {
  const day = "2026-05-16";
  const row = (values) => ({ day, values });
  request.mockResolvedValue({
    start: "2026-05-10", end: day,
    checks: [
      { scope: "daily", results: [
        { route: "sleep", status: "ok", count: 2, days: [
          {...row({ total_sleep_duration: 27000, deep_sleep_duration: 5400 }), period: "long_sleep"},
          {...row({ total_sleep_duration: 1800, deep_sleep_duration: 0 }), period: "sleep"},
        ] },
        { route: "daily_sleep", status: "ok", count: 1, days: [row({ score: 87 })] },
      ] },
      { scope: "workout", results: [{ route: "workout", status: "empty", count: 0 }] },
      { scope: "heart_health", results: [
        { route: "vO2_max", status: "forbidden", count: 0 },
        { route: "daily_cardiovascular_age", status: "empty", count: 0 },
      ] },
      { scope: "session", results: null },
    ],
  });
  const { close } = open((await finishOura(request, false, vi.fn())).view);
  expect(await screen.findByText("2 of 4 scopes readable")).toBeTruthy();
  expect(screen.getByText("8h")).toBeTruthy();
  expect(screen.getByText("Nap · 30m")).toBeTruthy();
  expect(screen.getByText(/Score 87/)).toBeTruthy();
  expect(screen.getByText("Deep 1h 30m")).toBeTruthy();
  expect(screen.getByText("No records")).toBeTruthy();
  expect(screen.getByText("Partial access")).toBeTruthy();
  expect(screen.getByText("Not granted")).toBeTruthy();
  await fireEvent.click(screen.getByText("Close preview"));
  expect(close).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/preview", {});
});

test.each(["expired", "storage", "permission"])("a %s error does not start another authorization", async (problem) => {
  request.mockResolvedValue({ problem });
  const reload = vi.fn();
  expect((await finishOura(request, false, reload)).message).toBeTruthy();
  expect(reload).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/preview", {});
});

test("a cached report can be reopened and cleared without repeating OAuth", async () => {
  const day = "2026-05-16";
  const rows = [
    { day, period: "long_sleep", values: { total_sleep_duration: 27000 } },
    { day, period: "late_nap", values: { total_sleep_duration: 900 } },
    { day: "2026-05-15", period: "long_sleep", values: { total_sleep_duration: 23400 } },
  ];
  const saved = ouraSummary({
    start: "2026-05-10", end: day,
    checks: [{ scope: "daily", results: [
      { route: "sleep", status: "ok", count: 3, days: rows },
      { route: "daily_sleep", status: "ok", count: 1, days: [{day, values: { score: 86 }}] },
      { route: "daily_readiness", status: "forbidden", count: 0 },
    ] }],
  });
  expect(saved.connected).toBe(true);
  expect(saved.passed).toBe(0);
  expect(saved.nights.map((n) => n.score)).toEqual([86, undefined]);
  const {clear} = open(saved);
  expect(screen.getByText("6h 30m")).toBeTruthy();
  expect(screen.getByText("7h 45m")).toBeTruthy();
  await click("Clear preview");
  expect(clear).toHaveBeenCalledOnce();
  expect(request).not.toHaveBeenCalled();
});

test.each(["forbidden", "unauthorized", "unavailable", "empty"])(
  "%s sleep never creates a pill, and only an empty success confirms access",
  async (status) => {
    const result = {
      start: "2026-05-10", end: "2026-05-16",
      checks: [
        { scope: "daily", results: [{ route: "sleep", status, count: 0 }] },
        { scope: "session", results: null },
      ],
    };
    const view = ouraSummary(result);
    expect(view.connected).toBe(status === "empty");
    expect(view.nights).toEqual([]);
  },
);

test("a saved connection has a single explicit authorization action", async () => {
  const {connect, preview} = manage({ connected: false });
  expect(connect).not.toHaveBeenCalled();
  await click("Connect Oura");
  expect(connect).toHaveBeenCalledOnce();
  expect(preview).not.toHaveBeenCalled();
  request.mockResolvedValue({ problem: "busy" });
  expect(await beginOura(request, async () => true, true)).toMatch(/busy/);
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/connect", {});
});

test("an unavailable status can be retried without asking for consent", async () => {
  const {reload, connect} = manage({ failed: true });
  await click("Retry");
  expect(reload).toHaveBeenCalledOnce();
  expect(connect).not.toHaveBeenCalled();
});

test("existing sleep-only users must explicitly opt in to more data", async () => {
  const {connect} = manage({ connected: true });
  expect(connect).not.toHaveBeenCalled();
  await click("Add more Oura data");
  expect(connect).toHaveBeenCalledOnce();
  expect(request).not.toHaveBeenCalled();
});

test("each scope has a status and export includes measurements but no connection details", async () => {
  const {connect} = manage({ connected: true, expanded: true, scopes: ["daily","workout","tag"],
    coverage: { daily:"ok", workout:"empty", tag:"incomplete" } });
  expect(screen.getByText("Synced")).toBeTruthy();
  expect(screen.getByText("Incomplete")).toBeTruthy();
  expect(screen.getByText("No records")).toBeTruthy();
  expect(screen.getAllByText("Not granted")).toHaveLength(5);
  request.mockResolvedValue({ connected: true, days: [], metrics: [{scope:"daily"}], scopes: ["daily"] });
  await click("Download Oura data");
  expect(JSON.parse(download.mock.calls[0][1])).toEqual({sleep:[], metrics:[{scope:"daily"}]});
  expect(connect).not.toHaveBeenCalled();
});

test("sync refreshes the card and disconnect requires a second deliberate click", async () => {
  const {removed, reload, connect} = manage({ connected: true });
  request.mockResolvedValue({});
  await fireEvent.click(screen.getByText("Sync now"));
  expect(await screen.findByText("Sync complete.")).toBeTruthy();
  expect(reload).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/sync", {});
  await fireEvent.click(screen.getByText("Disconnect Oura"));
  await fireEvent.click(screen.getByText("Keep connection"));
  expect(request).toHaveBeenCalledOnce();
  await fireEvent.click(screen.getByText("Disconnect Oura"));
  await click("Disconnect and keep history");
  expect(request).toHaveBeenLastCalledWith("oura/pause", {});
  expect(reload).toHaveBeenCalledTimes(2);
  expect(removed).not.toHaveBeenCalled();
  await click("Delete Oura data");
  await click("Cancel");
  expect(request).toHaveBeenCalledTimes(2);
  await click("Delete Oura data");
  await click("Permanently delete Oura data");
  expect(request).toHaveBeenLastCalledWith("oura/disconnect", {});
  expect(removed).toHaveBeenCalledOnce();
  expect(connect).not.toHaveBeenCalled();
});

test.each([{ linked: true }, { problem: "linked" }])("a link return %o reloads data once with no report", async (result) => {
  const reload = vi.fn();
  request.mockResolvedValue(result);
  expect(await finishOura(request, false, reload)).toEqual({ linked: true });
  expect(reload).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/preview", {});
});


test("disconnected history can be downloaded or erased without reauthorization", async () => {
  const {connect, removed} = manage({connected: false, retained: true});
  expect(screen.queryByText("Sync now")).toBeNull();
  request.mockResolvedValue({retained:true, days:[], metrics:[]});
  await click("Download Oura data");
  expect(download).toHaveBeenCalledOnce();
  await click("Delete Oura data");
  request.mockResolvedValue({problem:"erasing"});
  await click("Permanently delete Oura data");
  expect(screen.getByRole("status").textContent).toMatch(/still in progress/);
  expect(removed).not.toHaveBeenCalled();
  expect(connect).not.toHaveBeenCalled();
});

test("pending erasure permits retry without sync, export or reconnect", async () => {
  const {removed} = manage({connected:false, erasing:true});
  expect(screen.queryByText("Connect Oura")).toBeNull();
  expect(screen.queryByText("Download Oura data")).toBeNull();
  request.mockResolvedValue({connected:false});
  await click("Retry deletion");
  expect(removed).toHaveBeenCalledOnce();
});
