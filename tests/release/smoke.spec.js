import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === baseURL
      ? route.continue()
      : route.abort(),
  );
});

test("journal autosave survives a reload and appears in Log", async ({
  page,
}) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("Add journal entry").click();
  await button("Gratitude").click();
  await page
    .getByRole("textbox", { name: "Gratitude entry" })
    .fill("Synthetic release journal");
  await expect(page.getByText(/Auto-saved/)).toBeVisible();
  await page.reload();
  await button("Log").click();
  const summary = page
    .locator("summary")
    .filter({ hasText: "Synthetic release journal" });
  await expect(summary).toBeVisible();
  await summary.click();
  await expect(
    page
      .locator("details[open] p")
      .filter({ hasText: "Synthetic release journal" }),
  ).toBeVisible();
});

test("template windows fit both narrow and wide viewports", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Apps", exact: true }).click();
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  const windows = page.getByRole("button", {
    name: /^Edit .* supplements at /,
  });
  await expect(windows).toHaveCount(5);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const boxes = await windows.evaluateAll((elements) =>
      elements.map((element) => {
        const { top, left, right, width } = element.getBoundingClientRect();
        return { top, left, right, width };
      }),
    );
    for (const box of boxes) {
      expect(box.width).toBeGreaterThan(0);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
    }
    if (width === 390) expect(boxes[4].top).toBeGreaterThan(boxes[0].top);
    else expect(boxes[4].top).toBeCloseTo(boxes[0].top);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

test("Strength and Cardio rest independently on Home across saves and reloads", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const button = name => page.getByRole("button", { name, exact: true });
  const cards = page.locator(".fourGrid .bucket");
  await expect(cards.locator("h2")).toHaveText([
    "Sleep", "Supplements", "Strength", "Cardio", "Mobility", "Recovery", "Journal", "Meditation",
  ]);
  const strength = page.locator(".bucket0");
  const cardio = page.locator(".bucket4");
  const dialog = page.getByRole("dialog");
  const toggle = async (name, checked) => {
    await button("Plan " + name).click();
    const rest = dialog.getByRole("switch", { name: name + " rest day" });
    await expect(rest).toHaveAttribute("aria-checked", String(checked));
    await rest.click();
    await expect(dialog).toHaveCount(0);
  };
  await expect(cardio).toContainText("Nothing scheduled");
  await expect(cards.getByText("Rest day")).toHaveCount(0);
  await button("Plan Cardio").click();
  await expect(dialog.getByRole("switch")).not.toBeChecked();
  await button("Close").click();
  await expect(cardio).toContainText("Nothing scheduled");
  await toggle("Strength", false);
  await expect(strength.locator(".restStatus")).toBeVisible();
  await expect(cardio).toContainText("Nothing scheduled");
  await toggle("Cardio", false);
  await page.reload();
  await expect(cards.locator(".restStatus")).toHaveText(["Rest day", "Rest day"]);
  await toggle("Strength", true);
  await expect(strength).toContainText("Nothing scheduled");
  await expect(cardio.locator(".restStatus")).toBeVisible();
  await toggle("Strength", false);
  await button("Plan Cardio").click();
  await dialog.getByRole("button", {name:"Walking", exact:true}).click();
  await button("Save activity").click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(cardio).toContainText("Walking");
  await expect(cardio.locator(".restStatus")).toHaveCount(0);
  await expect(strength.locator(".restStatus")).toBeVisible();
  await button("Plan Cardio").click();
  await expect(dialog.getByRole("switch")).toBeDisabled();
  await button("Close").click();
  await button("Plan Strength").click();
  await dialog.getByRole("button", {name:"New strength session"}).click();
  await expect(dialog.getByLabel("Title", {exact:true})).toBeVisible();
});

test("Yoga and Tai Chi can be logged at home or in a class under Mobility", async ({ page }) => {
  const button = name => page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog");
  const location = modal.getByRole("combobox", { name: "Location" });
  const card = page.locator(".bucket1");
  await page.goto("/");
  for (const [activity, where] of [["Yoga", "Home"], ["Tai Chi", "Class"]]) {
    await button("Plan Mobility").click();
    await modal.getByRole("button", { name: activity, exact: true }).click();
    await expect(location).toHaveValue("Home");
    await location.selectOption(where);
    await button("Save activity").click();
    await expect(modal).toHaveCount(0);
    await page.reload();
    await card.getByRole("button", { name: activity, exact: true }).click();
    await expect(location).toHaveValue(where);
    await button("Close").click();
  }
});
