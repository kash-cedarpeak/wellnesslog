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
