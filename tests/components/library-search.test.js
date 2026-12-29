import "./dialog.js";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import Daily from "../../src/Daily.svelte";
import WellEditor from "../../src/WellEditor.svelte";
import Editor from "../../src/Editor.svelte";
import { fresh } from "../../src/six.js";

afterEach(cleanup);
const props = () => ({ submit: vi.fn(), close: vi.fn(), busy: false, error: "" });
const button = (name) => screen.getByRole("button", { name });
const input = (name) => screen.getByRole("combobox", { name });

test("edit a supplement window, preserve the amount and allow a custom second name", async () => {
  const user = userEvent.setup();
  const { submit, ...rest } = props();
  const items = [{ name: "Vitamin C", amount: "one", done: false }];
  const groups = [{ title: "Morning", time: "07:00", items }];
  const daily = { repeat: "Paused", start: "2026-01-01", groups };
  render(Daily, {
    ...rest,
    submit,
    base: { body: { daily } },
    day: daily.start,
    initialSlot: 0,
  });
  const first = input("Item 1");
  await user.clear(first);
  await user.type(first, "mag");
  expect(
    screen
      .getAllByRole("option")
      .filter((o) => o.closest("ul"))[0]
      .textContent.trim(),
  ).toBe("Magnesium glycinate");
  await user.keyboard("{ArrowDown}{Enter}");
  expect(first.value).toBe("Magnesium glycinate");
  expect(screen.getByLabelText("Amount 1").value).toBe("one");
  expect(submit).not.toHaveBeenCalled();
  await user.click(button("Add supplement"));
  await user.type(input("Item 2"), "Custom mix");
  expect(screen.getByRole("status").textContent).toContain("keep this name");
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(rest.close).not.toHaveBeenCalled();
  await user.click(button("Save template"));
  expect(
    submit.mock.calls[0][0][0].body.daily.groups[0].items.map((i) => i.name),
  ).toEqual(["Magnesium glycinate", "Custom mix"]);
  expect(items[0].name).toBe("Vitamin C");
});

test("dated list uses the saved unit, accounts for another window, and permits an override", async()=>{
  const user=userEvent.setup(), options=props(), date="2026-07-14";
  const label={name:"Whey protein",product:"Example",unit:"scoop",units:2,daily:1,nutrients:{protein:40}};
  const body={type:"Supplement",date,time:"12:00",items:[{name:"",amount:""}]};
  const windows=[{id:"earlier",body:{date,type:"Supplement",items:[{name:"Whey",amount:"0.5 scoop"}]}}];
  render(WellEditor,{...options,windows,base:{body:{nutrition:{labels:[label]}}},
    draft:{id:"lunch",version:1,body}});
  await user.type(input("Name"),"whey");
  await user.click(screen.getByRole("option",{name:"Whey protein"}));
  const amount=screen.getByLabelText("Amount");
  expect(amount.value).toBe("0.5 scoops");
  await user.clear(amount);
  await user.tab();
  expect(amount.value).toBe("0.5 scoops");
  await user.clear(amount);
  await user.type(amount,"1.5");
  await user.tab();
  expect(amount.value).toBe("1.5 scoops");
  expect(body.items[0].amount).toBe("");
});

test("supplement list editor matches library aliases and saves the display name", async () => {
  const user = userEvent.setup();
  const options = props();
  const body = { type: "Supplement", time: "08:00", items: [{ name: "", amount: "" }] };
  render(WellEditor, {
    ...options,
    base: { body: {} },
    draft: { routine: true, id: "old", version: 1, body },
  });
  await user.type(input("Name"), "lucetin");
  await user.click(screen.getByRole("option", { name: "Lutein + Zeaxanthin" }));
  await user.click(button("Save template"));
  expect(options.submit.mock.calls[0][0][0].body.routines[0].items[0].name).toBe(
    "Lutein + Zeaxanthin",
  );
});

test("strength template adds a matching exercise once and preserves custom exercise modes", async () => {
  const user = userEvent.setup();
  const options = props();
  const body = fresh("Strength");
  const custom = [{ name: "My hold", group: "Legs", equipment: "Bands", mode: "sec" }];
  render(Editor, {
    ...options,
    templates: [],
    video: vi.fn(),
    profile: { custom, unit: "lb" },
    draft: { kind: "template", version: 1, id: body.id, body },
  });
  const field = input("Find an exercise");
  await user.type(field, "sauna");
  expect(screen.getByRole("status").textContent).toMatch(/No matching exercises/);
  await user.clear(field);
  await user.type(field, "bench press");
  const bench = screen.getAllByRole("option").find((o) => o.closest("ul"));
  const title = bench.firstChild.textContent.trim();
  await user.click(bench);
  expect(field.value).toBe("");
  await user.type(field, title);
  expect(
    screen
      .getAllByRole("option")
      .some((o) => o.closest("ul") && o.firstChild.textContent.trim() === title),
  ).toBe(false);
  await user.clear(field);
  await user.type(field, "my hold{Enter}");
  expect(options.submit).not.toHaveBeenCalled();
  await user.click(button("Save template"));
  const result = options.submit.mock.calls[0][0][0].body.exercises;
  expect(result.map((e) => e.name)).toEqual([title, "My hold"]);
  expect(result[1].sets[0].qty).toBe(30);
  expect(body.exercises).toHaveLength(0);
});
