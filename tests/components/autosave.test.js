import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/svelte";
import { tick } from "svelte";
import WellEditor from "../../src/WellEditor.svelte";
import { list, save } from "../../src/api.js";

// jsdom has dialog elements but no native dialog lifecycle.
beforeAll(() => {
  const proto = HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  return () => {
    delete proto.showModal;
    delete proto.close;
  };
});

vi.mock("../../src/api.js", async (original) => ({
  ...(await original()),
  save: vi.fn(),
  list: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

function journal() {
  vi.useFakeTimers();
  const close = vi.fn(),
    afterJournal = vi.fn();
  const draft = {
    id: "test-note",
    version: 0,
    body: {
      type: "Journal",
      option: "Thoughts",
      date: "2024-02-29",
      text: "",
    },
  };
  render(WellEditor, {
    draft,
    close,
    afterJournal,
    busy: false,
    error: "",
    base: {},
    submit: vi.fn(),
  });
  const field = screen.getByRole("textbox");
  return {
    close,
    afterJournal,
    field,
    type: (value) => fireEvent.input(field, { target: { value } }),
    finish: async () => {
      await fireEvent.click(screen.getByRole("button", { name: "Done" }));
      await vi.advanceTimersByTimeAsync(0);
      await tick();
    },
  };
}

const saved = { version: 1, updated: "2026-01-02T00:00:00Z" };

test("offline before delivery keeps the draft editable and retries the newest text", async () => {
  save
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce([saved]);
  list
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce([]);
  const editor = journal();
  await editor.type("first idea");
  await vi.advanceTimersByTimeAsync(650);
  expect(screen.getByRole("status").textContent).toMatch(/retry/);
  await editor.finish();
  expect(editor.close).not.toHaveBeenCalled();
  expect(editor.field.value).toBe("first idea");
  expect(editor.field.readOnly).toBe(false);
  await editor.type("new idea");
  await editor.finish();
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.lastCall[0][0]).toMatchObject({
    id: "test-note",
    version: 0,
    body: { text: "new idea" },
  });
  expect(editor.close).toHaveBeenCalledOnce();
  expect(editor.afterJournal).toHaveBeenCalledOnce();
});

test("lost acknowledgement and in-flight edits preserve both versions in order", async () => {
  const pending = Promise.withResolvers();
  save
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce([{ ...saved, version: 2 }]);
  const editor = journal();
  await editor.type("first");
  await vi.advanceTimersByTimeAsync(650);
  const first = save.mock.calls[0][0][0];
  await editor.type("second");
  await editor.finish();
  expect(editor.close).not.toHaveBeenCalled();
  pending.reject(new TypeError("connection lost"));
  await vi.advanceTimersByTimeAsync(0);
  list.mockResolvedValueOnce([{ ...first, ...saved }]);
  await editor.finish();
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.lastCall[0][0]).toMatchObject({
    version: 1,
    body: { time: first.body.time, text: "second" },
  });
  expect(editor.close).toHaveBeenCalledOnce();
});

test("a different server edit after interruption is never overwritten", async () => {
  save.mockRejectedValueOnce(new TypeError("offline"));
  const editor = journal();
  await editor.type("mine");
  await editor.finish();
  const first = save.mock.calls[0][0][0];
  list.mockResolvedValueOnce([
    { ...first, ...saved, body: { ...first.body, text: "other" } },
  ]);
  await editor.finish();
  expect(screen.getByRole("status").textContent).toMatch(/another tab/);
  expect(editor.field.value).toBe("mine");
  expect(save).toHaveBeenCalledOnce();
  expect(editor.close).not.toHaveBeenCalled();
});
