import { test, expect, type Page } from "@playwright/test";

// Demo data lives in the server's memory, so tests that save run one at a time.
test.describe.configure({ mode: "serial" });

const PEOPLE = "/w/studio/people";
const signIn = async (page: Page, name: string) => {
  await page.goto("/sign-in");
  await page.getByLabel("Work email", { exact: true }).fill(`${name}@studio.example`);
  await page.getByLabel("Password", { exact: true }).fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "My Work" })).toBeVisible();
};
const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("UI-PW-03: directory filters live in the URL and Back restores them with focus", async ({ page }) => {
  await signIn(page, "ana");
  await page.getByRole("link", { name: "People", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search people" }).fill("noor");
  await expect(page).toHaveURL(/q=noor/);
  await page.getByRole("combobox", { name: "Skill", exact: true }).selectOption("playwright");
  await expect(page).toHaveURL(/q=noor.*skill=playwright/);
  await expect(page.getByText("1 person", { exact: true })).toBeVisible();
  const noor = page.getByRole("main").getByRole("link", { name: "Noor Al-Mansoor" });
  await noor.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Noor Al-Mansoor" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/q=noor.*skill=playwright/);
  await expect(noor).toBeFocused();
  await page.getByRole("searchbox", { name: "Search people" }).fill("nobody-here");
  await expect(page.getByText("No matching people")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Clear filters" }).first().click();
  await expect(noor).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Invite teammates" })).toHaveCount(0);
});

test("UI-PW-04: owner, teammate and unknown profiles", async ({ page }) => {
  await signIn(page, "ana");
  await page.goto(`${PEOPLE}/u_ana`);
  await expect(page.getByRole("link", { name: "Edit profile" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy work email" })).toHaveCount(0);
  await page.goto(`${PEOPLE}/u_dev`);
  await expect(page.getByRole("button", { name: "Copy work email" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit profile" })).toHaveCount(0);
  for (const tab of ["Work", "Projects", "Activity"]) {
    await page.getByRole("navigation", { name: "Profile" }).getByRole("link", { name: tab }).click();
    await expect(page).toHaveURL(new RegExp(`tab=${tab.toLowerCase()}`));
  }
  await page.reload();
  await expect(page.getByRole("navigation", { name: "Profile" }).getByRole("link", { name: "Activity" })).toHaveAttribute("aria-current", "page");
  await page.goto(`${PEOPLE}/u_nobody`);
  await expect(page.getByText("This person isn't available.")).toBeVisible();
});

test("UI-PW-05: a board preview works by mouse and keyboard, and Back returns to the same place", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await signIn(page, "maya");
  await page.goto("/w/studio/p/REG/board");
  const trigger = page.getByRole("region", { name: "In Review column" }).getByRole("button", { name: /^Preview / }).first();
  await trigger.scrollIntoViewIfNeeded();
  await trigger.hover();
  const card = page.getByRole("dialog", { name: /preview$/ });
  await expect(card.getByRole("link", { name: "View profile" })).toBeVisible();
  // Moving into the card keeps it open, and the issue stays closed.
  await card.hover();
  await page.waitForTimeout(400);
  await expect(card).toBeVisible();
  await expect(page).toHaveURL(/\/board$/);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);

  await trigger.click();
  await expect(card).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(trigger).toBeFocused();

  const position = () => page.evaluate(() => [document.querySelector("main")?.scrollTop, document.querySelector("[data-keep-scroll]")?.scrollLeft]);
  await page.locator("main").evaluate((main) => { main.scrollTop = 120; });
  await trigger.click();
  await card.getByRole("link", { name: "View profile" }).focus();
  const before = await position();
  expect(Number(before[1])).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/people\/u_/);
  await page.goBack();
  await expect(trigger).toBeVisible();
  expect(await position()).toEqual(before);
  expect(await page.evaluate(() => document.activeElement?.hasAttribute("data-member-link"))).toBe(true);
});

test("UI-PW-05: a preview opens by touch", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  await signIn(page, "maya");
  await page.goto("/w/studio/p/REG/board");
  await page.getByRole("button", { name: /^Preview / }).first().tap();
  await page.getByRole("dialog", { name: /preview$/ }).getByRole("link", { name: "View profile" }).tap();
  await expect(page).toHaveURL(/\/people\/u_/);
  await context.close();
});

test("UI-PW-06: saving, cancelling and leaving personal settings", async ({ page }) => {
  await signIn(page, "samira");
  const account = page.getByRole("button", { name: /^Account menu/ });
  await account.click();
  await page.getByRole("menuitem", { name: "Personal settings" }).click();
  await expect(page).toHaveURL(/\/preferences$/);

  const title = page.getByLabel("Job title");
  await page.getByLabel("Display name").fill("Samira Brooks-Lee");
  await title.fill("Chief of staff");
  await page.getByLabel("Timezone").selectOption("Asia/Tokyo");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your profile is saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Account menu for Samira Brooks-Lee" })).toBeVisible();
  await page.reload();
  await expect(title).toHaveValue("Chief of staff");
  await expect(page.getByLabel("Timezone")).toHaveValue("Asia/Tokyo");

  await title.fill("Something else");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(title).toHaveValue("Chief of staff");

  await page.getByLabel("Display name").fill(" ");
  await title.fill("Kept");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(page.getByLabel("Display name")).toBeFocused();
  await expect(title).toHaveValue("Kept");

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "People", exact: true }).click();
  await expect(page).toHaveURL(/\/preferences$/);
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  await account.click();
  await expect(page.getByRole("menuitemradio", { name: "dark" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "dark" }).focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveClass(/light/);
  await expect(page.getByRole("menuitemradio", { name: "light" })).toHaveAttribute("aria-checked", "true");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/slider.png`, animations: "disabled" });
  await page.getByRole("menuitem", { name: "View profile" }).click();
  await expect(page.getByRole("heading", { name: "Samira Brooks-Lee" })).toBeVisible();
  await expect(page.getByRole("main").getByText("Chief of staff")).toBeVisible();
});

test("UI-PW-06: an edit made elsewhere isn't overwritten", async ({ page, context }) => {
  await signIn(page, "dev");
  await page.goto("/w/studio/preferences");
  const other = await context.newPage();
  await other.goto("/w/studio/preferences");
  await other.getByLabel("Job title").fill("From the other tab");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByText("Your profile is saved.")).toBeVisible();

  const title = page.getByLabel("Job title");
  await title.fill("My typed title");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toContainText("changed somewhere else");
  await expect(title).toHaveValue("My typed title");
  // Saving again must not slip past the check.
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();
  await expect(page.getByRole("alert")).toContainText("changed somewhere else");
  await page.getByRole("button", { name: /load the latest version/ }).click();
  await expect(title).toHaveValue("From the other tab");
});

test("UI-PW-01: rail, drawer and account menu by keyboard, with admin actions hidden from others", async ({ page }) => {
  await signIn(page, "samira");
  await expect(page.getByRole("link", { name: "Workspace settings" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Invite teammates" })).toHaveCount(0);
  await page.getByRole("button", { name: "Collapse workspace rail" }).click();
  await expect(page.getByRole("link", { name: "People", exact: true })).toBeVisible();
  const account = page.getByRole("button", { name: /^Account menu/ });
  await account.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "View profile" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();

  await page.setViewportSize({ width: 390, height: 800 });
  const menu = page.getByRole("button", { name: "Open workspace navigation" });
  await menu.click();
  const drawer = page.getByRole("dialog", { name: "Workspace navigation" });
  await expect(drawer.getByRole("link", { name: "People", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(menu).toBeFocused();
});

test("AT-11: people pages and previews in dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await signIn(page, "maya");
  for (const path of ["/people", "/people/u_ana", "/preferences", "/p/REG/board"]) {
    await page.goto(`/w/studio${path}`);
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    if (path.endsWith("board")) {
      await page.getByRole("button", { name: /^Preview / }).first().click();
      await expect(page.getByRole("dialog", { name: /preview$/ }).getByRole("link", { name: "View profile" })).toBeVisible();
    }
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/dark${path.replace(/[/]/g, "_")}.png` });
  }
});

test("UI-PW-06: uploading, sharing and removing a photo", async ({ page, browser, baseURL }) => {
  await signIn(page, "noor");
  await page.goto("/w/studio/preferences");
  await page.getByLabel("Job title").fill("Still typing");
  const picture = page.getByRole("region", { name: "Photo" }).locator("img");
  const file = page.getByLabel("Choose a photo");

  await file.setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(page.getByRole("alert")).toContainText("couldn't be opened");
  await expect(picture).toHaveAttribute("src", "/images/people/noor.jpg");

  await file.setInputFiles("public/images/people/ana.jpg");
  await expect(page.getByText("Your photo is saved.")).toBeVisible();
  await expect(picture).toHaveAttribute("src", /^\/photos\//);
  const size = () => picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  await expect.poll(size).toEqual([320, 320]);
  const src = await picture.getAttribute("src") ?? "";
  await expect(page.getByRole("button", { name: /^Account menu/ }).locator("img")).toHaveAttribute("src", src);
  await expect(page.getByLabel("Job title")).toHaveValue("Still typing");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/photo.png` });

  const context = await browser.newContext({ baseURL });
  expect((await context.request.get(src)).status()).toBe(404);
  const colleague = await context.newPage();
  await signIn(colleague, "ana");
  await colleague.goto(`${PEOPLE}/u_noor`);
  await expect(colleague.getByRole("main").locator("img").first()).toHaveAttribute("src", src);
  expect((await context.request.get(src)).headers()["content-type"]).toBe("image/jpeg");
  await context.close();

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Your photo is removed.")).toBeVisible();
  await expect(picture).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Upload photo" })).toBeVisible();
});

test("UI-PW-03: directory filters line up", async ({ page }) => {
  await signIn(page, "maya");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PEOPLE);
    const boxes = await Promise.all([
      page.getByRole("searchbox", { name: "Search people" }),
      page.getByRole("combobox", { name: "Project", exact: true }),
      page.getByRole("combobox", { name: "Skill", exact: true }),
    ].map((control) => control.boundingBox()));
    const [search, project, skill] = boxes.map((box) => box ?? { x: 0, y: 0, width: 0, height: 0 });
    expect([project.height, skill.height]).toEqual([search.height, search.height]);
    expect(skill.y).toBe(project.y);
    expect(skill.width).toBeCloseTo(project.width, 0);
    if (width === 1440) expect(project.y).toBe(search.y);
    else expect(project.x).toBe(search.x);
  }
});

for (const width of [1440, 1280, 1024, 390]) {
  test(`AT-11: people pages fit at ${width}px`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
    page.on("pageerror", (error) => problems.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, "maya");
    for (const path of ["/my-work", "/people", "/people/u_ana", "/people/u_ana?tab=work", "/people/u_ana?tab=activity", "/preferences", "/p/REG/people", "/p/REG/overview", "/p/REG/issues/REG-4"]) {
      await page.goto(`/w/studio${path}`);
      await expect(page.getByRole("heading").first()).toBeVisible();
      await noOverflow(page);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${width}${path.replace(/[/?=]/g, "_")}.png` });
    }
    expect(problems).toEqual([]);
  });
}
