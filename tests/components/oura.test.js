import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { request } from "../../src/api.js";
import OuraPreview from "../../src/OuraPreview.svelte";
import { ouraSummary } from "../../src/oura.js";

vi.mock("../../src/api.js", () => ({ request: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function open(mode = "oura-preview", flush = vi.fn().mockResolvedValue(true)) {
  const close = vi.fn();
  render(OuraPreview, { close, mode, flush });
  return close;
}
const connect = () => fireEvent.click(screen.getByText("Continue to Oura"));

test("the preview waits for a deliberate click and protects unsaved edits", async () => {
  const flush = vi.fn().mockResolvedValue(false);
  open("", flush);
  expect(request).not.toHaveBeenCalled();
  await connect();
  expect((await screen.findByRole("alert")).textContent).toMatch(/pending edits/);
  expect(request).not.toHaveBeenCalled();
});

test("declining consent never exchanges a code or accepts a foreign redirect", async () => {
  open("oura-cancelled");
  expect(screen.getByRole("alert").textContent).toMatch(/cancelled/);
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValue({ url: "https://developer.ouraring.com.invalid/authorize?" });
  await connect();
  expect(request).toHaveBeenCalledWith("oura/start", {});
  expect(await screen.findByText(/Could not start/)).toBeTruthy();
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
  const close = open();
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

test("expired authorization offers a deliberate retry", async () => {
  request.mockResolvedValue({ problem: "expired" });
  open();
  expect((await screen.findByRole("alert")).textContent).toMatch(/expired/);
  expect(screen.getByText("Continue to Oura")).toBeTruthy();
  expect(request).toHaveBeenCalledOnce();
});

test("reopening the checked preview shows the selected day without repeating OAuth", async () => {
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
  const close = vi.fn(), onReport = vi.fn();
  render(OuraPreview, { saved, close, onReport, selected: "2026-05-15", flush: vi.fn() });
  expect(screen.getByText("6h 30m").closest("details").open).toBe(true);
  expect(screen.getByText("7h 45m").closest("details").open).toBe(false);
  await fireEvent.click(screen.getByText("Clear preview"));
  expect(onReport).toHaveBeenCalledExactlyOnceWith(null);
  expect(close).toHaveBeenCalledOnce();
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
    request.mockResolvedValue(result);
    const onReport = vi.fn();
    render(OuraPreview, { mode: "oura-preview", close: vi.fn(), flush: vi.fn(), onReport });
    expect(await screen.findByText(/of 2 scopes readable/)).toBeTruthy();
    if (status === "empty") {
      expect(onReport).toHaveBeenCalledWith(expect.objectContaining({ nights: [], connected: true }));
    } else {
      expect(onReport).toHaveBeenCalledWith(null);
    }
  },
);

test("saving sleep has a separate authorization action from the one-time preview", async () => {
  request.mockResolvedValue({ url: "https://invalid.example" });
  render(OuraPreview, { close: vi.fn(), flush: vi.fn().mockResolvedValue(true), link: { connected: false } });
  expect(screen.getByText("Test all eight scopes once")).toBeTruthy();
  await fireEvent.click(screen.getByText("Connect and sync sleep"));
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/link", {});
});

test("sync refreshes the card and disconnect requires a second deliberate click", async () => {
  const removed = vi.fn(), reload = vi.fn();
  request.mockResolvedValue({});
  render(OuraPreview, {
    close: vi.fn(), flush: vi.fn(), link: {connected: true}, removed, reload,
  });
  await fireEvent.click(screen.getByText("Sync now"));
  expect(await screen.findByText("Sync complete.")).toBeTruthy();
  expect(reload).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledExactlyOnceWith("oura/sync", {});
  await fireEvent.click(screen.getByText("Disconnect Oura"));
  await fireEvent.click(screen.getByText("Keep connection"));
  expect(request).toHaveBeenCalledOnce();
  await fireEvent.click(screen.getByText("Disconnect Oura"));
  await fireEvent.click(screen.getByText("Disconnect and delete Oura sleep"));
  expect(request).toHaveBeenLastCalledWith("oura/disconnect", {});
  expect(removed).toHaveBeenCalledOnce();
});

test("returning from sync authorization reloads saved data instead of inventing an access report", async () => {
  const reload = vi.fn();
  request.mockResolvedValue({ linked: true });
  render(OuraPreview, {
    mode: "oura-preview", link: {connected: false}, close: vi.fn(), flush: vi.fn(), reload,
  });
  await screen.findByText("Connect and sync sleep");
  expect(reload).toHaveBeenCalledOnce();
  expect(screen.queryByText("Access report")).toBeNull();
});
