import { expect, test } from "@playwright/test";

// Model a separate client per scenario so reloads in earlier tests cannot
// exhaust the next browser's request budget on the shared loopback server.
let nextClient = 1;
test.beforeEach(async ({ page, baseURL }) => {
  await page.setExtraHTTPHeaders({ "X-Real-IP": `192.0.2.${nextClient++}` });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === baseURL
      ? route.continue()
      : route.abort(),
  );
});

test("a PDF and screenshot can be reviewed locally before saving", async ({
  page,
  baseURL,
}) => {
  await page.setContent(`
    <main style="font:24px Arial;padding:40px;width:610px">
      <p>Date collected: 06/11/2024</p>
      <p>Glucose 91 mg/dL</p>
    </main>
  `);
  const pdf = await page.pdf();
  const png = await page.locator("main").screenshot();
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await expect(button("Health Profile")).toHaveCount(0);
  await button("Account").click();
  await expect(button("Health Profile")).toHaveCount(0);
  await button("Dismiss").click();
  await button("Apps").click();
  await button("Health Profile").click();
  await expect(page.getByRole("region",{name:"Macro plan"})).toHaveCount(0);
  const transfers = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || new URL(r.url()).origin !== baseURL)
      transfers.push(r.url());
  });
  for (const [name, mimeType, buffer] of [
    ["report.pdf", "application/pdf", pdf],
    ["report.png", "image/png", png],
  ]) {
    await button("Add lab results").click();
    const choosing = page.waitForEvent("filechooser");
    await button("Upload a report").click();
    await (await choosing).setFiles({
      name, mimeType, buffer,
    });
    const reading = page.getByRole("group", { name: "Reading 1" });
    await expect(reading).toContainText("Glucose", { timeout: 15000 });
    await expect(reading.getByRole("textbox")).toHaveCount(0);
    await button("Edit result 1").click();
    await expect(reading.getByLabel("Test name")).toHaveValue("Glucose", {
      timeout: 15000,
    });
    await expect(reading.getByLabel("Result", { exact: true })).toHaveValue("91");
    await expect(reading.getByLabel("Unit")).toHaveValue("mg/dL");
    await expect(reading.getByLabel("Collection date")).toHaveValue("2024-06-11");
    await expect(button("Save 1 result")).toBeDisabled();
    await button("Cancel").click();
  }
  expect(transfers).toEqual([]);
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

test("Stretch uses optional templates at either location and saves an editable checklist", async ({ page }) => {
  await page.setViewportSize({width:390, height:844});
  await page.goto("/");
  const modal = page.getByRole("dialog");
  await page.getByRole("button", {name:"Plan Mobility", exact:true}).click();
  await modal.getByRole("button", {name:"Stretch", exact:true}).click();
  const picker = modal.getByRole("combobox", {name:"Start from a template"});
  const location = modal.getByRole("combobox", {name:"Location"});
  await expect(picker).toHaveValue("");
  await expect(modal.locator(".editMove")).toHaveCount(0);
  await location.selectOption("Home");
  await expect(modal.locator(".homeGuide")).toHaveCount(0);
  await picker.selectOption({label:"Stretch · Legs and hips · 10 min"});
  await expect(modal.locator(".editMove")).toHaveCount(5);
  await expect(modal).toContainText("Figure-four stretch");
  await expect(modal.getByLabel("Minutes", {exact:true})).toHaveValue("10");
  await location.selectOption("Stretch Zone");
  await expect(picker.locator("option:checked")).toContainText("Legs and hips");
  await location.selectOption("Home");
  await modal.getByLabel("Minutes", {exact:true}).fill("15");
  await modal.getByRole("button", {name:"Save activity"}).click();
  await expect(modal).toHaveCount(0);
  await page.reload();
  await page.locator(".bucket1").getByRole("button", {name:"Stretch", exact:true}).click();
  await expect(modal.locator(".homeGuide")).toHaveCount(0);
  await expect(location).toHaveValue("Home");
  await expect(modal.locator(".exerciseLog")).toHaveCount(5);
  await expect(modal.getByRole("button", {name:/Play Figure-four stretch/})).toBeVisible();
  await expect(modal).toContainText("15 min");
});

test("Mobility templates persist at the selected location with editable exercises and demos", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  const button=name=>page.getByRole("button",{name,exact:true});
  const modal=page.getByRole("dialog");
  const location=modal.getByRole("combobox",{name:"Location"});
  for(const [activity,routine,move] of [
    ["Yoga","Hands and knees","Thread the needle"],
    ["Tai Chi","Foundations","Cloud hands"],
    ["Step Mobility","Stair routine","Step-up with overhead reach"],
  ]){
    await button("Plan Mobility").click();
    await modal.getByRole("button",{name:activity,exact:true}).click();
    const picker=modal.getByRole("combobox",{name:"Start from a template"});
    await expect(picker).toHaveValue("");
    await expect(modal.locator(".editMove")).toHaveCount(0);
    if(activity==="Yoga"){
      await location.selectOption("Class");
      for(const [label,exercise] of [["Standing","Chair pose"],["On your back","Happy baby"]]){
        await picker.selectOption({label:"Yoga · "+label+" · 10 min"});
        await expect(modal).toContainText(exercise);
      }
    }else{
      await expect(location).toHaveCount(0);
      await expect(modal).toContainText("Home");
    }
    await picker.selectOption({label:activity+" · "+routine+" · 10 min"});
    await expect(modal.getByLabel("Minutes",{exact:true})).toHaveValue("10");
    await expect(modal.locator(".editMove")).toHaveCount(5);
    await expect(modal).toContainText(move);
    await button("Save activity").click();
    await expect(modal).toHaveCount(0);
    await page.reload();
    await page.locator(".bucket1").getByRole("button",{name:activity,exact:true}).click();
    await expect(modal.locator(".homeGuide")).toHaveCount(0);
    await expect(modal.locator(".exerciseLog")).toHaveCount(5);
    if(activity==="Yoga")await expect(location).toHaveValue("Class");
    else await expect(location).toHaveCount(0);
    await modal.getByRole("button",{name:new RegExp("^Play "+move+" on ")}).click();
    const video=page.getByRole("dialog",{name:move,exact:true});
    await expect(video.locator("iframe")).toHaveAttribute("src",/^https:\/\/www\.youtube-nocookie\.com\/embed\//);
    if(activity==="Step Mobility")await expect(video).toContainText("third example");
    await video.getByRole("button",{name:"Close"}).click();
    await button("Close").click();
  }
});

test("Apps separates exercise browsing from tennis videos and planning", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Apps").click();
  await button("Exercise library").click();
  await expect(page.getByLabel("Filter group")).not.toContainText(/Tennis|Recovery|Cardio/);
  await expect(button("Add Foam Roll · Quads")).toHaveCount(1);
  await expect(button("Add Happy baby")).toHaveCount(1);
  const exerciseCard = page.locator(".moveCard").filter({ has: button("Add Happy baby") });
  await exerciseCard.click({ position: { x: 4, y: 4 } });
  await expect(page.getByRole("dialog", { name:"Happy baby", exact:true })).toBeVisible();
  await button("Close").click();
  await button("Play Happy baby on YouTube").click();
  const demo = page.getByRole("dialog", { name:"Happy baby", exact:true });
  await expect(demo).toContainText("tailbone");
  await expect(demo.locator("iframe")).toHaveCount(1);
  await demo.getByRole("button", { name:"Close" }).click();
  await expect(button("Add Steam Room")).toHaveCount(0);
  await expect(button("Add Cycling")).toHaveCount(0);
  await expect(button("Add Singles")).toHaveCount(0);
  await button("Apps").click();
  await button("Tennis Drills").click();
  await expect(page.locator(".exerciseCards .moveCard")).toHaveCount(10);
  await expect(button("Add exercise")).toHaveCount(0);
  const drillCard = page.locator(".moveCard").filter({ has: button("Add Serve Practice") });
  const description = drillCard.locator(".gearInfo small");
  await description.scrollIntoViewIfNeeded();
  // The card's guide button receives the tap at the description's coordinates.
  const box = await description.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole("dialog", { name:"Serve Practice", exact:true })).toBeVisible();
  await button("Close").click();
  await button("Play Serve Practice on YouTube").click();
  const modal = page.getByRole("dialog");
  await expect(modal.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
  await button("Close").click();
  await button("Add Serve Practice").click();
  await expect(modal.getByRole("combobox", { name: "Activity", exact: true })).toHaveValue("Tennis");
  await expect(modal.getByLabel("Minutes", { exact: true })).toHaveValue("15");
  await button("Add drill").click();
  const picker = page.getByRole("dialog", { name: "Tennis Drills" });
  await picker.getByRole("button", { name: "Add Volley Practice" }).click();
  await button("Done (2)").click();
  await expect(modal.locator(".editMove")).toHaveCount(2);
  await button("Save activity").click();
  await expect(modal).toHaveCount(0);
  await page.reload();
  const tennis = page.locator(".bucket4").getByTitle("Open Serve Practice");
  await expect(tennis).toHaveText("Tennis");
  await tennis.click();
  await expect(modal.locator(".exerciseLog")).toHaveCount(2);
  await expect(modal.getByLabel("Complete Serve Practice")).toBeVisible();
  await expect(modal.getByLabel("Complete Volley Practice")).toBeVisible();
});

test("check-ins survive reload without changing activity totals", async ({page}) => {
  await page.setViewportSize({width:375,height:820});
  await page.goto("/");
  const sleep=page.locator(".bucket7");
  const report=page.getByRole("button",{name:/Daily wellness report/});
  const progress=report.locator(".summaryStats");
  const count=await progress.textContent();
  const button=name=>sleep.getByRole("button",{name,exact:true});
  if(await button("Morning check-in").isVisible())await button("Morning check-in").click();
  await button("Rested").press("Enter");
  await expect(button("Morning · Rested")).toBeVisible();
  await page.locator(".dateRail button:not(.currentDay)").first().click();
  await expect(button("Morning · Rested")).toHaveCount(0);
  await page.locator(".dateRail button.currentDay").click();
  await expect(button("Morning · Rested")).toBeVisible();
  await page.reload();
  await expect(button("Morning · Rested")).toBeVisible();
  expect(await progress.textContent()).toBe(count);
  const preview=report.locator(".previewText");
  await expect(preview).toContainText("felt rested");
  await preview.click();
  const dialog=page.getByRole("dialog",{name:"Daily wellness report"});
  await expect(dialog.locator(".fullBrief")).toHaveText(await preview.textContent());
  await expect(dialog).toContainText("Morning · Rested");
  await dialog.locator("summary").filter({hasText:"Streaks"}).click();
  await expect(dialog.locator(".streaks .line")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await button("Morning · Rested").click();
  await button("Clear answer").click();
  await expect(button("Morning · Rested")).toHaveCount(0);
  await page.reload();
  await expect(sleep).toBeVisible();
  await expect(button("Morning · Rested")).toHaveCount(0);
  if(await button("Morning check-in").isVisible())await button("Morning check-in").click();
  await button("Okay").click();
  await expect(button("Morning · Okay")).toBeVisible();
});

test("supplement history preserves a checkoff and a skipped repeat through a schedule edit", async ({page}) => {
  const button = name => page.getByRole("button",{name,exact:true});
  const openPlan=async()=>{
    await button("Plan Supplements").click();
    await page.getByRole("button",{name:/^Daily supplements/}).click();
  };
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await openPlan();
  for (let i=1;i<=2;i++){
    await button("Add supplement").click();
    await page.getByRole("combobox",{name:"Item "+i}).fill("Vitamin C");
    await page.getByLabel("Amount "+i,{exact:true}).fill(i+" tablets");
  }
  await button("Save schedule").click();
  await page.getByTitle(/^Open Upon Waking/).click();
  await page.getByRole("checkbox",{name:"Taken Vitamin C"}).first().check();
  await expect(page.getByRole("checkbox",{name:"Taken Vitamin C"}).first()).toBeEnabled();
  await button("Skip Vitamin C").last().click();
  await expect(button("Undo skip Vitamin C")).toBeEnabled();
  await page.keyboard.press("Escape");
  await openPlan();
  await page.getByLabel("Amount 1",{exact:true}).fill("new amount");
  await button("Save schedule").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await page.getByTitle(/^Open Upon Waking/).click();
  await expect(page.getByRole("checkbox",{name:"Taken Vitamin C"}).first()).toBeChecked();
  await expect(button("Undo skip Vitamin C")).toBeVisible();
  await button("Vitamin C").first().click();
  await expect(page.getByText("What the studies looked at")).toBeVisible();
  await button("View intake and regimen changes").click();
  const history=page.getByRole("dialog",{name:"Supplement history"});
  await expect(history.getByRole("article")).toHaveCount(2);
  await expect(history.getByText("1 tablets",{exact:true})).toBeVisible();
  await history.getByRole("button",{name:"Regimen changes"}).click();
  await expect(history.getByText(/1 tablets.*→.*new amount/)).toBeVisible();
  for(const width of [390,768,1360]){
    await page.setViewportSize({width,height:844});
    expect(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  }
});

test("In plan is independent of the window selected later in Templates", async ({ page }) => {
  const button = name => page.getByRole("button", { name, exact: true });
  const library = async () => {
    await button("Apps").click();
    await button("Supplement library").click();
  };
  const card = page.locator(".moveCard").filter({ has: button("Vitamin E") });
  const details = page.getByRole("dialog", { name: "Vitamin E", exact: true });
  const toggle = details.getByRole("switch", { name: "In plan", exact: true });
  await page.setViewportSize({width: 390, height: 844});
  await page.goto("/");
  await expect(page.getByRole("navigation", {name:"Main"}).getByRole("button").first()).toHaveText("Home");
  await library();
  await expect(page.locator(".reference :is(input, [role=switch])")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Out of Plan/ })).toBeVisible();
  await expect(page.getByText(/For research only|Potential additions/)).toHaveCount(0);
  await page.getByLabel("Find supplement").fill("Vitamin E");
  for (const surface of [".mealIcon", ".miniTags span:first-child", ":scope > button > svg"]) {
    await card.locator(surface).click();
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toHaveText("In plan");
    await expect(toggle).toHaveAccessibleDescription("");
    await button("Close").click();
  }
  await button("Vitamin E").click();
  await toggle.press("Space");
  await expect(toggle).toBeChecked();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await button("Close").click();
  await page.reload();
  await library();
  await page.getByLabel("Library filter").selectOption({ label: "In Plan" });
  await expect(card).toBeVisible();
  for (const width of [320, 768, 1360]) {
    await page.setViewportSize({width, height: 844});
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
  }

  await button("Apps").click();
  await button("Templates").click();
  await expect(page.getByRole("button", {name:/^Edit Upon Waking supplements at/})).toBeVisible();
  await button("Add to Lunch").click();
  const editor = page.getByRole("dialog", {name:"Lunch supplements"});
  await expect(editor.getByRole("combobox", {name:/^Item/})).toHaveCount(0);
  await editor.getByLabel("Repeat").selectOption({label:"Daily"});
  await button("Add supplement").click();
  await editor.getByRole("combobox", {name:"Item 1"}).click();
  await editor.getByRole("option", {name:"Vitamin E"}).click();
  await editor.getByLabel("Amount 1").fill("1 tablet");
  await button("Save schedule").click();
  await expect(editor).toHaveCount(0);

  await button("Home").click();
  const lunch = page.getByTitle(/^Open Lunch/);
  await lunch.click();
  const taken = page.getByRole("checkbox", {name:"Taken Vitamin E"});
  await taken.check();
  await expect(taken).toBeEnabled();
  await button("Vitamin E").click();
  await expect(toggle).toBeChecked();
  await expect(details.getByText(/Scheduled · Lunch/)).toBeVisible();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(details.getByText(/Scheduled · Lunch/)).toBeVisible();
  await page.reload();
  await lunch.click();
  await expect(taken).toBeChecked();
  await button("Close").click();
  await library();
  await page.getByLabel("Library filter").selectOption({label:"Out of Plan"});
  await expect(card).toBeVisible();
  await button("Vitamin E").click();
  await expect(toggle).not.toBeChecked();
  await expect(details.getByText(/Scheduled · Lunch/)).toBeVisible();
});

test("nutrition tabs stay in one row with the date and actions below",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  await page.goto("/");
  await button("Nutrition").click();
  const views=page.getByRole("group",{name:"Nutrition views"});
  const tabs=views.getByRole("button");
  await expect(tabs).toHaveText(["Food diary","My Foods","My Recipes","Macro Plan"]);
  await button("Previous day").click();
  for(const width of [320,390,768,1050,1280]){
    await page.setViewportSize({width,height:844});
    const checkRow=async()=>{
      expect(await tabs.evaluateAll(items=>items.every(el=>{
        const box=el.getBoundingClientRect();
        return box.top===items[0].getBoundingClientRect().top && box.left>=0 &&
          box.right<=innerWidth && el.scrollWidth<=el.clientWidth;
      }))).toBe(true);
    };
    await checkRow();
    const bar=await views.boundingBox();
    for(const control of [page.getByLabel("Diary date"),button("Add food")]){
      expect((await control.boundingBox()).y).toBeGreaterThanOrEqual(bar.y+bar.height);
    }
    await button("Macro Plan").click();
    await expect(page.getByRole("region",{name:"Macro plan"})).toBeVisible();
    await checkRow();
    await expect(page.getByLabel("Diary date")).toHaveCount(0);
    await expect(button("Add food")).toHaveCount(0);
    await button("Food diary").click();
    await expect(button("Today")).toBeVisible();
  }
});

test("nutrient coverage combines saved labels and dated scoops without changing library choices", async ({page})=>{
  const button = name => page.getByRole("button",{name,exact:true});
  const library = async () => {
    await button("Apps").click();
    await button("Supplement library").click();
  };
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await button("Plan Supplements").click();
  await button("Nutrient coverage").click();
  await expect(page.locator("dialog [data-nutrient]")).toHaveCount(30);
  await button("Close").click();
  await library();
  await expect(button("List")).toHaveAttribute("aria-pressed","true");
  await expect(button("Nutrient coverage")).toHaveCount(0);
  await button("History").click();
  await expect(page.getByRole("heading",{name:"Supplement history",exact:true})).toBeVisible();
  await button("List").click();
  await expect(button("Creatine monohydrate")).toBeVisible();
  const toggle = page.getByRole("switch",{name:"In plan",exact:true});
  await button("Whey protein").click();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await button("Close").click();
  await button("Labels").click();
  await page.getByLabel("Search supplement labels").fill("whey");
  await page.getByRole("button",{name:/Whey protein.*Add label/}).click();
  const labels = page.getByRole("dialog",{name:"Supplement Labels"});
  await labels.getByRole("button",{name:/Optimum Nutrition/}).click();
  await page.getByLabel(/How many scoops/).fill("1");
  await expect(labels.getByText(/48% DV/)).toBeVisible();
  expect(await labels.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await button("Save label").click();
  await expect(labels).toBeHidden();
  await button("Nutrition").click();
  const dialog = page.getByRole("dialog",{name:"Nutrient coverage"});
  const proteinRow=dialog.getByRole("button",{name:/^Protein /});
  await button("Nutrient coverage").click();
  await expect(proteinRow).toContainText("Supplements —");
  await button("Close").click();
  // A shake logged as lunch should neither trigger a duplicate warning
  // nor add a second scoop from the library's saved daily quantity.
  await button("Add to Lunch").click();
  await button("Enter manually").click();
  await page.getByLabel("Food name",{exact:true}).fill("Whey protein");
  await page.getByLabel("Values per",{exact:true}).fill("1 scoop");
  await page.getByLabel("Protein (g)",{exact:true}).fill("24");
  await button("Log food").click();
  await button("Nutrient coverage").click();
  await expect(proteinRow).toContainText("Supplements —");
  await expect(proteinRow.getByText("24 g",{exact:true})).toBeVisible();
  await expect(dialog.getByText("26 g left")).toBeVisible();
  await button("Close").click();
  await button("Macro Plan").click();
  await button("Set up macro plan").click();
  const form=page.getByRole("dialog",{name:"Macro plan",exact:true});
  await form.getByLabel("Height (ft)").fill("5");
  await form.getByLabel("Inches").fill("6");
  await form.getByLabel("Weight (lb)").fill("150");
  const year = await page.evaluate(()=>new Date().getFullYear());
  await form.getByLabel("Year of birth").fill(String(year-40));
  await form.getByLabel("Sex for estimate").selectOption("Female");
  await form.getByLabel("Usual activity").selectOption("Low active");
  await expect(form.getByText("111 g",{exact:true})).toBeVisible();
  await button("Save measurements").click();
  await button("Nutrient coverage").click();
  await expect(dialog.getByText("87 g left")).toBeVisible();
  await button("Close").click();
  await button("Edit plan").click();
  const edit = page.getByRole("dialog",{name:"Edit macro plan"});
  const cut = edit.getByRole("slider",{name:"Calorie reduction"});
  const protein = edit.getByRole("slider",{name:"Protein"});
  for (let i=0;i<10;i++) await cut.press("ArrowRight");
  for (let i=0;i<5;i++) await protein.press("ArrowRight");
  await expect(edit.getByLabel("Daily target")).toHaveValue("1978");
  await edit.getByRole("button",{name:"Save plan"}).click();
  await button("Nutrient coverage").click();
  await expect(dialog.getByText("100 g left",{exact:true})).toBeVisible();
  await page.reload();
  await button("Nutrition").click();
  await button("Macro Plan").click();
  await expect(page.getByText("124 g",{exact:true})).toBeVisible();
  await expect(page.getByText("Estimated maintenance · 2,228 kcal/day")).toBeVisible();
  await button("Nutrient coverage").click();
  await expect(dialog.locator("[data-nutrient]")).toHaveCount(31);
  await expect(dialog.getByRole("table")).toHaveCount(0);
  await proteinRow.click();
  const sources = page.getByRole("dialog",{name:"Protein sources"});
  await expect(sources.getByText("Whey protein · Food",{exact:true})).toBeVisible();
  await expect(sources.getByRole("heading",{name:"Suggested foods"})).toBeVisible();
  await expect(sources.getByRole("button",{name:/^Plain nonfat Greek yogurt/})).toBeVisible();
  await expect(sources.getByText("82 g left with this serving")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await sources.getByRole("button",{name:"Back to coverage"}).click();
  await expect(proteinRow).toBeFocused();
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await button("Close").click();
  await button("Log").click();
  await page.locator(".feedFilters").getByRole("button",{name:"Supplements",exact:true}).click();
  await button("Nutrient coverage").click();
  await expect(proteinRow).toContainText("24 / 124 g");
  await expect(proteinRow.getByText("24 g",{exact:true})).toBeVisible();
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await button("Close").click();
  await library();
  await button("Whey protein").click();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await button("Close").click();
  await button("Nutrition").click();
  await button("Nutrient coverage").click();
  await expect(dialog.getByRole("button",{name:"Supplement Labels",exact:true})).toBeVisible();
  await expect(dialog.getByText("Loading daily entries…")).toHaveCount(0);
  await expect(dialog.getByText("100 g left",{exact:true})).toBeVisible();
  await button("Close").click();
  await page.getByRole("button",{name:/^Whey protein.*1 scoop/}).click();
  await button("Remove").click();
  await expect(page.getByRole("checkbox",{name:"Whey protein eaten"})).toHaveCount(0);

  // A saved label outside the library plan still applies to a scheduled dose.
  await button("Apps").click();
  await button("Templates").click();
  await button("Add to Breakfast").click();
  await page.getByRole("combobox",{name:"Repeat"}).selectOption({label:"Daily"});
  await button("Add supplement").click();
  await page.getByRole("combobox",{name:"Item 1"}).fill("Whey protein");
  const amount=page.getByLabel("Amount 1",{exact:true});
  await expect(amount).toHaveValue("1 scoop");
  await amount.fill("2");
  await amount.press("Tab");
  await expect(amount).toHaveValue("2 scoops");
  await button("Save schedule").click();
  await button("Home").click();
  const openCoverage = async () => {
    await button("Plan Supplements").click();
    await button("Nutrient coverage").click();
  };
  await openCoverage();
  await expect(proteinRow.getByText("48 g",{exact:true})).toHaveCount(0);
  await expect(proteinRow).toContainText("Supplements —");
  await button("Close").click();
  await page.getByTitle(/^Open Breakfast/).click();
  const whey = page.getByRole("checkbox",{name:"Taken Whey protein"});
  await whey.check();
  await expect(whey).toBeEnabled();
  await button("Close").click();
  await page.reload();
  await openCoverage();
  await expect(proteinRow.getByText("48 g",{exact:true})).toBeVisible();
  await button("Close").click();
  await library();
  await button("Whey protein").click();
  await expect(toggle).not.toBeChecked();
});

test("a label with no Daily Value and an exact reduction over 1,000 survive reload", async({page})=>{
  await page.setViewportSize({width:360,height:800});
  const button = name=>page.getByRole("button",{name,exact:true});
  const dialog = page.getByRole("dialog",{name:"Nutrient coverage"});
  await page.goto("/");
  await button("Apps").click();
  await button("Supplement library").click();
  await button("Cocoa flavanols").click();
  await page.getByRole("switch",{name:"In plan",exact:true}).click();
  await button("Close").click();
  await button("Labels").click();
  await expect(page.getByRole("heading",{name:"Supplement Labels"})).toBeVisible();
  await page.getByLabel("Search supplement labels").fill("cocoa");
  await page.getByRole("button",{name:/Cocoa flavanols.*Add label/}).click();
  const labels=page.getByRole("dialog",{name:"Supplement Labels"});
  await labels.getByRole("button",{name:/CocoaVia.*capsules/}).click();
  await button("Increase daily amount").click();
  await expect(labels.getByText("250 mg",{exact:true})).toBeVisible();
  expect(await labels.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await button("Save label").click();
  await expect(labels).toBeHidden();
  await button("Nutrition").click();
  await button("Nutrient coverage").click();
  await expect(dialog.getByRole("button",{name:/^Protein /})).toBeVisible();
  await expect(dialog.getByText("Cocoa flavanols",{exact:true})).toHaveCount(0);
  await button("Close").click();
  await button("Macro Plan").click();
  if (await button("Set up macro plan").isVisible()) {
    await button("Set up macro plan").click();
    const form=page.getByRole("dialog",{name:"Macro plan",exact:true});
    await form.getByLabel("Height (ft)").fill("5");
    await form.getByLabel("Inches").fill("6");
    await form.getByLabel("Weight (lb)").fill("150");
    await form.getByLabel("Year of birth").fill(String((await page.evaluate(()=>new Date().getFullYear()))-40));
    await form.getByLabel("Sex for estimate").selectOption("Female");
    await form.getByLabel("Usual activity").selectOption("Low active");
    await button("Save measurements").click();
  }
  await button("Edit plan").click();
  const edit=page.getByRole("dialog",{name:"Edit macro plan"});
  await edit.getByLabel("Daily target").fill("1101");
  await expect(edit.getByRole("slider",{name:"Calorie reduction"})).toHaveValue("1127");
  await button("Save plan").click();
  await expect(edit).toBeHidden();
  await page.reload();
  await button("Nutrition").click();
  await button("Macro Plan").click();
  await expect(page.getByText("1,101",{exact:true})).toBeVisible();
  await button("Apps").click();
  await button("Templates").click();
  await button("Add to Dinner").click();
  await page.getByRole("combobox",{name:"Repeat"}).selectOption({label:"Daily"});
  await button("Add supplement").click();
  await page.getByRole("combobox",{name:"Item 1"}).fill("Cocoa flavanols");
  await button("Save schedule").click();
  await button("Home").click();
  await page.getByTitle(/^Open Dinner/).click();
  await page.getByRole("checkbox",{name:"Taken Cocoa flavanols"}).check();
  await button("Close").click();
  await button("Nutrition").click();
  await button("Nutrient coverage").click();
  await expect(dialog.getByText("Daily intake",{exact:true})).toBeVisible();
  const compounds = dialog.getByRole("region",{name:"Other bioactive compounds"});
  await expect(compounds.getByRole("button",{name:/Cocoa flavanols.*250 mg/})).toBeVisible();
  await expect(compounds.getByText(/CocoaVia|%/)).toHaveCount(0);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test("a food portion contributes across nutrients, persists on reload and can be removed",async({page})=>{
  const button = name=>page.getByRole("button",{name,exact:true});
  const chart = page.getByRole("dialog",{name:"Nutrient coverage",exact:true});
  const open = async()=>{
    await button("Home").click();
    await button("Plan Supplements").click();
    await button("Nutrient coverage").click();
    await expect(button("+ Add food")).toBeEnabled();
  };
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await open();
  // This suite shares a journal. Capture the supplement baseline before adding food.
  const protein = chart.getByRole("button",{name:/^Protein /});
  const before = await protein.locator(".ratio").innerText();
  const baseline = parseFloat(before.replaceAll(",","")) || 0;
  const fiber = chart.getByRole("button",{name:/^Fiber /});
  // Return to a nutrient near the end of the list without opening a second dialog.
  const zinc = chart.getByRole("button",{name:/^Zinc /});
  await zinc.scrollIntoViewIfNeeded();
  const offset = await chart.evaluate(el=>el.scrollTop);
  await zinc.click();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await button("Back to coverage").click();
  await expect(zinc).toBeFocused();
  expect(await chart.evaluate(el=>el.scrollTop)).toBe(offset);
  await fiber.click();
  await page.getByRole("button",{name:/^Raspberries/}).click();
  await page.getByLabel("Amount",{exact:true}).fill("0.5");
  await button("Log food").click();
  await expect(fiber.getByText("4 g",{exact:true})).toBeVisible();
  expect(await chart.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.reload();
  await open();
  await expect(fiber.getByText("4 g",{exact:true})).toBeVisible();
  await expect(protein).toContainText("Food 0.74 g");
  await expect(protein).toContainText((baseline + 0.74).toFixed(2) + " / ");
  await button("Coverage by Food").click();
  const food=chart.getByRole("region",{name:/Raspberries/});
  await expect(food.getByText("0.74 g",{exact:true})).toBeVisible();
  await expect(food.getByText("14% DV")).toBeVisible();
  expect(await chart.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await chart.getByRole("button",{name:/Raspberries.*Edit/}).click();
  await button("Remove").click();
  await expect(chart.getByText("No eaten food for this date.")).toBeVisible();
});

test("a recipe import persists published servings or resumes as a draft on mobile",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  const dish={"@type":"Recipe",name:"Five bowl soup",recipeYield:"5",
    recipeInstructions:["Wash the vegetables.","Cook until tender."],
    recipeIngredient:Array.from({length:38},(_,i)=>`1 tbsp ingredient ${i+1}`),
    nutrition:{servingSize:"1 serving",calories:"385 kcal",proteinContent:"25 g",fatContent:"19 g",carbohydrateContent:"29 g",fiberContent:"8 g"}};
  await page.route("**/api/nutrition/recipe",route=>route.fulfill({json:dish}));
  await page.setViewportSize({width:320,height:740});
  await page.goto("/");
  await button("Nutrition").click();
  await button("My Recipes").click();
  await button("New recipe").click();
  await button("Import from URL").click();
  await page.getByLabel("Recipe URL").fill("https://recipes.example/soup");
  await button("Import recipe").click();
  await expect(page.getByText("385 kcal per serving",{exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:/Original recipe/})).toHaveAttribute("href","https://recipes.example/soup");
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(38);
  await expect(button("Save recipe")).toBeInViewport();
  expect(await page.getByRole("dialog").evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
  await button("Save recipe").click();
  await expect(button("Add "+dish.name)).toBeVisible();
  await button("New recipe").click();
  await page.getByLabel("Recipe name").fill("Soup in progress");
  await button("Import list").click();
  await page.getByLabel("Ingredient list").fill("1/4 cup dal\n2 tbsp rice");
  await button("Review ingredients").click();
  await button("Save draft").click();
  await expect(button("Continue Soup in progress")).toBeVisible();
  await page.reload();
  await button("Nutrition").click();
  await button("My Recipes").click();
  await expect(button("Add Soup in progress")).toHaveCount(0);
  await button("Continue Soup in progress").click();
  await expect(page.getByText("0 of 2 ingredients matched")).toBeVisible();
  await button("Cancel").click();
  const viewRecipe=()=>page.getByRole("button",{name:/^Five bowl soup/}).click();
  await viewRecipe();
  await expect(page.getByText("Wash the vegetables.")).toBeVisible();
  await button("Ingredients (38)").click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveText(dish.recipeIngredient);
  await button("Edit recipe").click();
  await page.getByLabel("My notes").fill("Add lemon next time.");
  await page.getByLabel("Step 1",{exact:true}).fill("Chop the vegetables.");
  await button("Save recipe").click();
  await expect(button("Add "+dish.name)).toBeVisible();
  await page.reload();
  await button("Nutrition").click();
  await button("My Recipes").click();
  await viewRecipe();
  await expect(page.getByText("Chop the vegetables.")).toBeVisible();
  await expect(page.getByText("Add lemon next time.")).toBeVisible();
  await button("Log serving").click();
  await expect(page.getByLabel("Restaurant (optional)")).toHaveCount(0);
  await button("Cancel").click();
  await button("Edit "+dish.name).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveText(dish.recipeIngredient);
  await button("Cancel").click();
  await button("Add "+dish.name).click();
  await expect(page.getByLabel("Restaurant (optional)")).toHaveCount(0);
  await button("Log food").click();
  await expect(page.getByRole("checkbox",{name:dish.name+" eaten",exact:true})).toBeChecked();
});

test("a restaurant link can be corrected, saved to My Foods and logged after reload",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  const button=name=>page.getByRole("button",{name,exact:true});
  const food={name:"Vanilla shake",restaurant:"Test Cafe",portion:"20 oz",
    nutrients:{calories:220,protein:45,fat:2.5,carbs:3,fiber:1},menuFacts:{sodium:400,sugar:1}};
  await page.route("**/api/nutrition/menu",route=>route.fulfill({json:[food]}));
  await page.goto("/");
  await button("Nutrition").click();
  await button("Add to Lunch").click();
  await expect(button("Restaurant link")).toHaveCount(0);
  await button("Enter manually").click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.getByLabel("Restaurant Nutrition Link").fill("https://example.org/menu/vanilla");
  await button("Import nutrition").click();
  await expect(page.getByText("Menu · per 20 oz")).toBeVisible();
  await button("Edit label").click();
  await expect(page.getByLabel("Values per")).toHaveValue("20 oz");
  await expect(page.getByLabel("Protein (g)",{exact:true})).toHaveValue("45");
  await expect(page.locator(".menuSummary")).toContainText("220 kcal");
  await page.getByLabel("Energy (kcal)").fill("225");
  await expect(page.locator(".menuSummary")).toContainText("225 kcal");
  await expect(page.getByLabel("Sodium (mg)")).toHaveValue("400");
  await button("Save to My Foods").click();
  await expect(button("Add Vanilla shake · Test Cafe")).toBeVisible();
  await page.reload();
  await button("Nutrition").click();
  await button("My Foods").click();
  await button("Add Vanilla shake · Test Cafe").click();
  const modal=page.getByRole("dialog");
  await expect(modal).toContainText("225 kcal");
  await modal.getByText("All nutrient amounts").click();
  await expect(modal).toContainText("400 mg");
  await button("Log food").click();
  await expect(page.getByRole("checkbox",{name:/Test Cafe eaten/})).toBeChecked();
});

test("personal restaurant foods and a saved recipe survive mobile reload",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  const fits=async()=>{
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll("dialog[open],dialog[open] .modalInside")].some(el=>el.scrollWidth>el.clientWidth+2));
    expect(overflow).toBe(false);
  };
  await page.setViewportSize({width:375,height:812});
  await page.goto("/");
  await button("Nutrition").click();
  await button("Add to Lunch").click();
  await page.getByLabel("Find a food").fill("burger");
  await page.getByRole("button",{name:/^Hamburger, from fast food, 1 medium patty/}).click();
  await page.getByLabel("Restaurant (optional)").fill("Market Grill");
  await fits();
  await button("Save to My Foods").click();
  const favorite=button("Add Hamburger, from fast food, 1 medium patty · Market Grill");
  await favorite.click();
  await button("Log food").click();
  await expect(page.getByRole("checkbox",{name:/Market Grill eaten/})).toBeChecked();
  await button("My Recipes").click();
  await button("New recipe").click();
  await page.getByLabel("Recipe name").fill("Weekend breakfast");
  await button("+ Add ingredient").click();
  await page.getByRole("button",{name:/^Migas/}).click();
  await button("Use ingredient").click();
  await fits();
  await button("Save recipe").click();
  await expect(button("Add Weekend breakfast")).toBeVisible();
  await page.reload();
  await button("Nutrition").click();
  await expect(page.getByRole("checkbox",{name:/Market Grill eaten/})).toBeChecked();
  await button("My Foods").click();
  const search=page.getByRole("searchbox",{name:"Search by food or restaurant"});
  await search.fill("different cafe");
  await expect(favorite).toHaveCount(0);
  await search.fill("grill burger");
  await expect(favorite).toBeVisible();
  await fits();
  await button("My Recipes").click();
  await button("Add Weekend breakfast").click();
  await button("Log food").click();
  await expect(page.getByRole("checkbox",{name:"Weekend breakfast eaten"})).toBeChecked();
  await fits();
});

async function sendSample(page){
  const sample=await page.evaluate(()=>document.createElement("canvas").toDataURL().split(",")[1]);
  await page.getByLabel("Meal image",{exact:true}).setInputFiles({name:"sample.png",mimeType:"image/png",buffer:Buffer.from(sample,"base64")});
  await page.getByRole("button",{name:"Send to OpenAI",exact:true}).click();
}

test("Meal Photo refines biryani without another image or a duplicate entry",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  await page.setViewportSize({width:375,height:812});
  let photos=0,corrections=0;
  await page.route("**/api/me?profile=1",async route=>{
    const res=await route.fetch();
    await route.fulfill({response:res,json:{...await res.json(),mealScan:true}});
  });
  await page.route("**/api/nutrition/scan",async route=>{
    photos++;
    await route.fulfill({json:{review:"local",foods:[{name:"Chicken biryani",grams:450,cups:null,uncertain:true}]}});
  });
  await page.route("**/api/nutrition/refine",async route=>{
    corrections++;
    const body=route.request().postDataJSON();
    expect(body.jpeg).toBeUndefined();
    expect(body.correction.portion).toBe("392 g");
    await route.fulfill({json:{mode:"ingredients",note:"Check the cooking fat and chicken portion.",
      parts:[{name:"White rice",grams:305},{name:"Chicken breast",grams:80},{name:"Ghee",grams:7}]}});
  });
  await page.goto("/");
  await button("Nutrition").click();
  await button("Add to Lunch").click();
  await button("Meal Photo").click();
  await sendSample(page);
  await button("Refine estimate").click();
  await page.getByLabel("What would you change?").fill("About two cups, more rice and less chicken");
  await button("Preview change").click();
  await expect(page.getByLabel("Grams to swap")).toHaveValue("20");
  await button("Light").click();
  await expect(button("Light")).toHaveAttribute("aria-pressed","true");
  await button("Regular").click();
  await button("Use estimate").click();
  await expect(page.getByText(/Original photo · Full plate · 468 kcal/)).toBeVisible();
  await expect(page.getByText(/Estimated range/)).toBeVisible();
  expect(corrections).toBe(0);
  await button("Refine estimate").click();
  await button("Suggest ingredients").click();
  await button("Send text to OpenAI").click();
  await expect(page.getByText("Total 392 g")).toBeVisible();
  const dialog=page.getByRole("dialog",{name:"Meal Photo",exact:true});
  for(const width of [320,390,1100]){
    await page.setViewportSize({width,height:812});
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await expect(button("Use estimate")).toBeDisabled();
  await page.getByLabel("I reviewed the change").check();
  await button("Use estimate").click();
  await expect(page.getByText("3 estimated ingredients")).toBeVisible();
  await button("Undo refinement").click();
  await button("Undo refinement").click();
  await expect(page.getByLabel("Biryani with chicken in g")).toHaveValue("450");
  await button("Cancel").click();
  expect([photos,corrections]).toEqual([1,1]);
});

test("Meal Photo previews a single saved recipe for a short dish name on mobile",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  const dish={"@type":"Recipe",name:"Easy Pakistani Haleem Recipe (Instant Pot)",recipeYield:"5",
    recipeIngredient:["1 cup lentils","1 cup grains"],nutrition:{servingSize:"1 serving",
      calories:"385 kcal",proteinContent:"25 g",carbohydrateContent:"29 g",fatContent:"19 g",fiberContent:"8 g"}};
  let photos=0;
  await page.route("**/api/me?profile=1",async route=>{
    const res=await route.fetch();
    await route.fulfill({response:res,json:{...await res.json(),mealScan:true}});
  });
  await page.route("**/api/nutrition/recipe",route=>route.fulfill({json:dish}));
  await page.route("**/api/nutrition/scan",async route=>{
    photos++;
    await route.fulfill({json:{foods:[{name:"haleem",grams:null,cups:null,uncertain:false}]}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await button("Nutrition").click();
  await button("My Recipes").click();
  await button("New recipe").click();
  await button("Import from URL").click();
  await page.getByLabel("Recipe URL").fill("https://recipes.example/stew");
  await button("Import recipe").click();
  await button("Save recipe").click();
  await expect(button("Add "+dish.name)).toBeVisible();
  await page.reload();
  await button("Nutrition").click();
  await button("Add to Lunch").click();
  await button("Meal Photo").click();
  await sendSample(page);
  const dialog=page.getByRole("dialog",{name:"Meal Photo",exact:true});
  await expect(dialog.getByText("385 kcal",{exact:true})).toBeVisible();
  await expect(dialog.getByText("Recipe estimate · 1 serving")).toBeVisible();
  await expect(page.getByLabel(dish.name+" in servings")).toHaveValue("1");
  await expect(button("Log meal")).toBeEnabled();
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  await dialog.getByRole("button",{name:"½",exact:true}).click();
  await expect(dialog.getByText("192.5 kcal",{exact:true})).toBeVisible();
  await button("Log meal").click();
  await expect(page.getByRole("checkbox",{name:dish.name+" eaten",exact:true})).toBeChecked();
  expect(photos).toBe(1);
});

test("Meal Photo resolves naan and offers USDA portions when grams are missing",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  await page.route("**/api/me?profile=1",async route=>{
    const res=await route.fetch();
    await route.fulfill({response:res,json:{...await res.json(),mealScan:true}});
  });
  let photos=0;
  await page.route("**/api/nutrition/scan",async route=>{
    photos++;
    await route.fulfill({json:{foods:[{name:"naan",grams:null,cups:null,uncertain:true}]}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await button("Nutrition").click();
  await button("Add to Lunch").click();
  await button("Meal Photo").click();
  await sendSample(page);
  const dialog=page.getByRole("dialog",{name:"Meal Photo",exact:true});
  await expect(dialog.getByText("Choose a portion",{exact:true})).toBeVisible();
  await expect(button("Log meal")).toBeDisabled();
  await expect(dialog.getByRole("button",{name:/1 piece.*44 g/})).toBeVisible();
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await dialog.getByRole("button",{name:/1 Naan.*177 g/}).click();
  await expect(dialog.getByText("550.5 kcal",{exact:true})).toBeVisible();
  await expect(button("Log meal")).toBeEnabled();
  await button("Choose portion size").click();
  await dialog.getByRole("button",{name:/1 piece.*44 g/}).click();
  await expect(dialog.getByText("136.8 kcal",{exact:true})).toBeVisible();
  await button("Cancel").click();
  expect(photos).toBe(1);
});

test("Cooking steps restores an older recipe on mobile only after review",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  const dish={"@type":"Recipe",name:"Family stew",recipeYield:"5",
    recipeIngredient:Array.from({length:38},(_,i)=>`1 tbsp ingredient ${i+1}`),
    nutrition:{servingSize:"1 serving",calories:"385 kcal",proteinContent:"25 g"}};
  const url="https://recipes.example/family-stew";
  await page.route("**/api/nutrition/recipe",route=>route.fulfill({json:{
    ...dish,recipeIngredient:["1 tsp salt"],recipeYield:"7",nutrition:{calories:"123 kcal"},
    recipeInstructions:Array.from({length:12},(_,i)=>`Direction ${i+1}.`)
  }}));
  await page.setViewportSize({width:320,height:740});
  await page.goto("/");
  await button("Nutrition").click();
  await button("My Recipes").click();
  await button("New recipe").click();
  await button("Import list").click();
  await page.getByLabel("Ingredient list").fill(JSON.stringify(dish));
  await button("Review ingredients").click();
  await button("Save recipe").click();
  const open=()=>page.getByRole("button",{name:/^Family stew/}).click();
  const dialog=page.getByRole("dialog");
  for(const action of ["Cancel","Save recipe"]){
    await open();
    await button("Cooking steps").click();
    await expect(page.getByLabel("Source link")).toHaveValue("");
    await page.getByLabel("Source link").fill(url+"?utm_source=test#method");
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
    await button("Import steps").click();
    await expect(page.getByLabel("Step 12",{exact:true})).toHaveValue("Direction 12.");
    await expect(page.getByLabel("Servings made")).toHaveValue("5");
    await expect(dialog.getByText("385 kcal per serving",{exact:true})).toBeVisible();
    await button(action).click();
    await expect(dialog).toHaveCount(0);
  }
  await page.reload();
  await button("Nutrition").click();
  await button("My Recipes").click();
  await open();
  await expect(dialog.getByRole("link",{name:/Original recipe/})).toHaveAttribute("href",url);
  await expect(dialog.getByRole("listitem")).toHaveCount(12);
  await button("Ingredients (38)").click();
  await expect(dialog.getByText("1 tbsp ingredient 38",{exact:true})).toBeVisible();
});

test("Meal Photo recognizes Margherita as a cheese pizza estimate with editable slices",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  await page.route("**/api/me?profile=1",async route=>{
    const res=await route.fetch();
    await route.fulfill({response:res,json:{...await res.json(),mealScan:true}});
  });
  await page.route("**/api/nutrition/scan",route=>route.fulfill({json:{
    foods:[{name:"margherita pizza",grams:null,cups:null,uncertain:true}]
  }}));
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await button("Nutrition").click();
  await button("Add to Lunch").click();
  await button("Meal Photo").click();
  await sendSample(page);
  const dialog=page.getByRole("dialog",{name:"Meal Photo",exact:true});
  await expect(dialog.getByText(/Estimated from USDA cheese pizza/)).toBeVisible();
  await expect(dialog.getByText(/No match/)).toHaveCount(0);
  await expect(button("Log meal")).toBeDisabled();
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  await dialog.getByRole("button",{name:/1 slice, medium pizza.*86 g/}).click();
  await expect(dialog.getByText("228.8 kcal",{exact:true})).toBeVisible();
  await dialog.getByRole("button",{name:"½",exact:true}).click();
  await expect(dialog.getByText("114.4 kcal",{exact:true})).toBeVisible();
  await expect(button("Log meal")).toBeEnabled();
});

test("Meal Photo remembers corrections across reloads, forgets them and reviews AI fallback",async({page})=>{
  const button=name=>page.getByRole("button",{name,exact:true});
  const check=page.getByRole("checkbox",{name:"Remember this match",exact:true});
  const dialog=page.getByRole("dialog",{name:"Meal Photo",exact:true});
  let scans=0;
  await page.route("**/api/me?profile=1",async route=>{
    const res=await route.fetch();
    await route.fulfill({response:res,json:{...await res.json(),mealScan:true}});
  });
  await page.route("**/api/nutrition/scan",async route=>{
    const body=route.request().postDataJSON();
    expect(Object.keys(body).sort()).toEqual(["consent","hint","jpeg"]);
    scans++;
    await route.fulfill({json:{foods:[{name:"Sunday special",grams:scans===1?200:100,cups:null,uncertain:true,
      ingredients:scans===1?[{name:"white rice",grams:150},{name:"chicken breast",grams:50}]:[],
      per100:{calories:148,protein:10,carbs:18,fat:4,fiber:2}}]}});
  });
  await page.setViewportSize({width:360,height:800});
  const scan=async()=>{
    await button("Nutrition").click();
    await button("Add to Lunch").click();
    await button("Meal Photo").click();
    await sendSample(page);
  };
  await page.goto("/");
  await scan();
  await expect(dialog.getByText("Estimated nutrition",{exact:true})).toBeVisible();
  await expect(dialog.getByText("281.5 kcal",{exact:true})).toBeVisible();
  await dialog.getByRole("button",{name:/Sunday special.*Change/}).click();
  await page.getByLabel("Find match for Sunday special").fill("Oatmeal");
  await dialog.getByRole("button",{name:/^Oatmeal, NFS/}).click();
  await check.click();
  await expect(dialog.getByText(/Saved to your profile/)).toBeVisible();
  await page.reload();
  await scan();
  await expect(check).toBeChecked();
  await expect(dialog.getByRole("button",{name:/Oatmeal, NFS.*Change/})).toBeVisible();
  await expect(page.getByLabel("Oatmeal, NFS in g")).toHaveValue("100");
  await check.click();
  await expect(dialog.getByText(/Saves the match now/)).toBeVisible();
  await page.reload();
  await scan();
  await expect(dialog.getByText("AI estimate",{exact:true})).toBeVisible();
  await expect(button("Log meal")).toBeDisabled();
  await dialog.getByRole("checkbox",{name:/I reviewed the AI/}).check();
  await expect(button("Log meal")).toBeEnabled();
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await button("Log meal").click();
  await expect(dialog).toHaveCount(0);
  expect(scans).toBe(3);
});

test("a measured teaspoon survives saving to My Foods, logging and reloading",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  const button=name=>page.getByRole("button",{name,exact:true});
  const modal=page.getByRole("dialog");
  await page.goto("/");
  await button("Nutrition").click();
  await button("Add to Lunch").click();
  await button("Enter manually").click();
  await page.getByLabel("Food name").fill("Sample oil");
  await page.getByLabel("Values per").fill("100 g");
  await page.getByLabel("Energy (kcal)").fill("900");
  await page.getByLabel("Fat (g)",{exact:true}).fill("100");
  await modal.getByRole("combobox",{name:"Unit",exact:true}).selectOption("tsp");
  await expect(button("Log food")).toBeDisabled();
  await page.getByLabel("Grams per teaspoon").fill("5");
  await expect(modal.locator(".menuSummary")).toContainText("45 kcal");
  await expect(modal).not.toContainText("1 tsp = 5 g");
  await expect(modal).not.toContainText("0.05 × 100 g");
  await button("Save to My Foods").click();
  await button("Add Sample oil").click();
  await expect(page.getByLabel("Grams per teaspoon")).toHaveValue("5");
  await expect(modal).toContainText("45 kcal");
  await button("Log food").click();
  await expect(page.getByRole("checkbox",{name:"Sample oil eaten"})).toBeChecked();
  await page.reload();
  await button("Nutrition").click();
  await page.getByRole("button",{name:/^Sample oil.*1 tsp/}).click();
  await expect(modal.getByRole("combobox",{name:"Unit",exact:true})).toHaveValue("tsp");
  await expect(modal.getByRole("spinbutton",{name:"Amount",exact:true})).toHaveValue("1");
  await expect(modal).toContainText("45 kcal");
  await modal.getByRole("spinbutton",{name:"Amount",exact:true}).fill("2");
  await expect(modal).toContainText("90 kcal");
  await button("Save food").click();
  await expect(page.getByRole("button",{name:/^Sample oil.*2 tsp/})).toBeVisible();
});

test("mobile barcode review shows live nutrition for the amount logged",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const button=name=>page.getByRole("button",{name,exact:true});
  const code="012345678905";
  await page.route("https://world.openfoodfacts.org/**",route=>route.fulfill({json:{product:{
    code,product_name:"Sample seed oil",nutrition_data_per:"100g",
    nutriments:{fat_100g:100,"energy-kcal_100g":880,carbohydrates_100g:0,proteins_100g:0,fiber_100g:0}
  }}}));
  await page.goto("/");
  await button("Nutrition").click();
  await button("Add to Breakfast").click();
  await button("Scan barcode").click();
  await page.getByLabel("Barcode number").fill(code);
  await button("Look up barcode").click();
  const modal=page.getByRole("dialog");
  const card=modal.locator(".menuSummary");
  const amount=modal.getByRole("spinbutton",{name:"Amount",exact:true});
  await expect(modal.getByRole("combobox",{name:"Unit",exact:true})).toHaveValue("g");
  await expect(modal.getByLabel("Fat (g)",{exact:true})).toHaveCount(0);
  await amount.fill("5");
  await expect(card).toContainText("44 kcal");
  await expect(card).toContainText("5 g");
  await expect(card).toBeInViewport({ratio:1});
  await expect(modal.getByText("880 kcal",{exact:true})).toHaveCount(0);
  await amount.fill("10");
  await expect(card).toContainText("88 kcal");
  await expect(card).toContainText("10 g");
  await modal.getByRole("combobox",{name:"Unit",exact:true}).selectOption("tsp");
  await expect(button("Log food")).toBeDisabled();
  await expect(card).toHaveCount(0);
  await amount.fill("1");
  await modal.getByLabel("Grams per teaspoon").fill("5");
  await expect(card).toContainText("44 kcal");
  await button("Log food").click();
  await page.reload();
  await button("Nutrition").click();
  await page.getByRole("button",{name:/^Sample seed oil.*1 tsp/}).click();
  await expect(card).toContainText("44 kcal");
  await expect(card).toContainText("5 g");
});
