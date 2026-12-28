import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Locator, type Page } from "@playwright/test";

/** Every test fails on a script error, a console error or a blocked resource. */
const test = base.extend<{ quiet: undefined }>({
  quiet: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
      page.on("request", (request) => {
        if (!request.url().startsWith("http://localhost:4318/"))
          problems.push(`outside request: ${request.url()}`);
      });
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const menu = (page: Page, name: string) => page.getByRole("combobox", { name });
const title = (page: Page, text: string) => expect(page.getByRole("heading", { level: 1 })).toHaveText(text);
const press = (page: Page, name: string) => button(page, name).click();

async function skip(page: Page) {
  await press(page, "Watch");
  await press(page, "Skip to end");
}

async function reachFriendship(page: Page, time = "9:00") {
  await page.goto("/");
  await press(page, time);
  await page.getByLabel("They agree on one time").check();
  await skip(page);
  await press(page, "Next: two streets");
  await skip(page);
  await press(page, "Connect two people");
}

async function pick(page: Page, early: string, late: string) {
  await menu(page, "Early Street").selectOption({ label: early });
  await menu(page, "Late Street").selectOption({ label: late });
}

const noSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

test("the documented visit, watching the first act to its end", async ({ page }) => {
  await page.goto("/");
  await title(page, "What time is dinner?");
  await press(page, "9:00");
  await title(page, "You said 9:00.");
  await page.getByLabel("They split into two groups").check();
  await press(page, "Watch");
  await press(page, "Pause");
  const held = await page.getByRole("heading", { level: 1 }).textContent();
  expect(held).toMatch(/^Evening \d+$/);
  await page.waitForTimeout(600);
  await title(page, held as string);
  await expect(page.getByRole("status")).toHaveText(`Paused at evening ${held?.split(" ")[1]}.`);
  await press(page, "Continue");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("One dinner, at 7:30.", {
    timeout: 12_000,
  });
  await expect(page.getByText("It took 19 evenings.", { exact: true })).toBeVisible();
  await expect(page.getByText("You guessed two groups.")).toBeVisible();
  await expect(page.getByText("You wanted 9:00. You got 7:30.")).toBeVisible();

  await press(page, "Next: two streets");
  await expect(page.getByText("so you live on Late Street")).toBeVisible();
  await skip(page);
  await title(page, "Each street agreed. The town didn’t.");
  await expect(page.getByText("Your street eats at 8:52.")).toBeVisible();

  await press(page, "Connect two people");
  await pick(page, "Early 1, knows 5", "Late 7, knows 5");
  await press(page, "Make them friends");
  await page.getByLabel("They meet partway, then stop").check();
  await press(page, "Watch");
  await expect(page.locator("[data-part=friendship]")).toHaveCSS("opacity", "0");
  await expect(page.getByText("Showing some evenings, not all of them.")).toBeVisible();
  await press(page, "Skip to end");
  await title(page, "One dinner, at 7:32.");
  await expect(page.getByText("It took 513 evenings: well over a year.", { exact: true })).toBeVisible();
  await expect(page.locator("[data-part=friendship]")).toHaveCSS("opacity", "1");

  await press(page, "Next: Olive, who won’t budge");
  await page.getByLabel("They ignore Olive").check();
  await skip(page);
  await title(page, "Dinner is at five.");
  await expect(page.getByText("It took 335 evenings.", { exact: true })).toBeVisible();
  await press(page, "Finish");
  await title(page, "So, can we agree?");
  await expect(page.getByText("513 evenings, dinner at 7:32.")).toBeVisible();
  await expect(page.getByText("not a prediction about real people")).toBeVisible();
  await press(page, "Start again");
  await title(page, "What time is dinner?");
});

test("the whole visit with the keyboard alone", async ({ page, browserName }) => {
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const reach = async (target: Locator) => {
    for (let i = 0; i < 20; i++) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press(tab);
    }
    throw new Error("Could not reach the control with the keyboard");
  };
  const enter = async (name: string) => {
    await reach(button(page, name));
    await page.keyboard.press("Enter");
  };
  const watch = async () => {
    await enter("Watch");
    await expect(button(page, "Pause")).toBeFocused();
    await enter("Skip to end");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  };
  const guess = async (label: string) => {
    // A radio group is one tab stop. Arrow keys choose within it.
    await reach(page.getByRole("radio").first());
    await page.keyboard.press("Space");
    for (let i = 0; i < 2 && !(await page.getByLabel(label).isChecked()); i++) {
      await page.keyboard.press("ArrowDown");
    }
    await expect(page.getByLabel(label)).toBeChecked();
  };

  await page.goto("/");
  await enter("7:30");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await enter("How this works");
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.getByRole("dialog").evaluate((element) => element.scrollTop)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(button(page, "How this works")).toBeFocused();
  await page.getByRole("heading", { level: 1 }).focus();
  await guess("They agree on one time");
  await watch();
  await expect(page.getByText("you nearly got it: 7:28")).toBeVisible();
  await enter("Next: two streets");
  await expect(page.getByText("right in the middle. We put you on Early Street.")).toBeVisible();
  await watch();
  await enter("Connect two people");
  for (const street of ["Early Street", "Late Street"]) {
    await reach(menu(page, street));
    // Typing finds an entry in a native menu without opening it.
    await page.keyboard.type(street === "Early Street" ? "Early 1," : "Late 7,");
    await expect(menu(page, street)).not.toHaveValue("");
  }
  await enter("Make them friends");
  await guess("Nothing much");
  await watch();
  await enter("Next: Olive, who won’t budge");
  await guess("Somewhere in between");
  await watch();
  await enter("Finish");
  await title(page, "So, can we agree?");
});

test("a friendship made by tapping the picture", async ({ page }) => {
  await reachFriendship(page);
  // Let everyone finish sitting down first.
  await page.waitForFunction(() => document.getAnimations().length === 0);
  for (const [person, street, name] of [
    [10, "Early Street", "Early 1, knows 5"],
    [25, "Late Street", "Late 7, knows 5"],
  ] as const) {
    const spot = await page.locator(`[data-person="${person}"]`).boundingBox();
    if (!spot) throw new Error("person not drawn");
    await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await expect(menu(page, street).locator("option:checked")).toHaveText(name);
  }
  await press(page, "Make them friends");
  await title(page, "Early 1 and Late 7 are friends.");
  await press(page, "Choose other people");
  await title(page, "Make one friendship.");
});

test("nothing runs without a guess or two people", async ({ page }) => {
  await page.goto("/");
  await press(page, "5:00");
  await press(page, "Watch");
  await title(page, "You said 5:00.");
  await reachFriendship(page, "5:00");
  await press(page, "Make them friends");
  await title(page, "Make one friendship.");
});

test("reduced motion goes straight to the result, with the start still visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await press(page, "5:00");
  await page.getByLabel("They never settle").check();
  await press(page, "Watch");
  await title(page, "One dinner, at 7:23.");
  await expect(page.getByText("Showing the start and the end.")).toBeVisible();
  await expect(page.locator(".trail")).toHaveCount(40);
  await expect(page.locator(".moves").first()).toHaveCSS("transition-duration", /^0s$|^1e-0?5s$/);
});

test("a hidden tab pauses", async ({ page }) => {
  await page.goto("/");
  await press(page, "9:00");
  await page.getByLabel("They never settle").check();
  await press(page, "Watch");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(button(page, "Continue")).toBeVisible();
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [1180, 700],
] as const) {
  test(`accessible and uncut at ${width} by ${height}`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "one engine is enough for these rules");
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const check = async () => {
      await noSidewaysScroll(page);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
      const small = await page
        .locator("main button:visible, main select:visible")
        .evaluateAll((controls) =>
          controls.filter((c) => c.getBoundingClientRect().height < 43.9).map((c) => c.textContent),
        );
      expect(small).toEqual([]);
    };
    await page.goto("/");
    await check();
    await press(page, "9:00");
    await check();
    await page.getByLabel("They never settle").check();
    await press(page, "Watch");
    await check();
    await press(page, "Next: two streets");
    await check();
    await press(page, "Watch");
    await press(page, "Connect two people");
    await pick(page, "Early 1, knows 5", "Late 7, knows 5");
    await check();
    await press(page, "Make them friends");
    await page.getByLabel("Nothing much").check();
    await press(page, "Watch");
    await check();
    await press(page, "Next: Olive, who won’t budge");
    await page.getByLabel("Somewhere in between").check();
    await press(page, "Watch");
    await press(page, "Finish");
    await check();
    await press(page, "How this works");
    await check();
  });
}

test("the running screen fits a small phone without scrolling", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await press(page, "9:00");
  await page.getByLabel("They never settle").check();
  await press(page, "Watch");
  await press(page, "Pause");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const box = await button(page, "Skip to end").boundingBox();
  expect((box?.y ?? 999) + (box?.height ?? 0)).toBeLessThanOrEqual(568);
});

test("the shared link has its picture and words without scripts", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain('property="og:image" content="https://can-we-agree.vercel.app/share.png"');
  expect(html).toContain("<noscript>");
  const image = await request.get("/share.png");
  expect(image.headers()["content-type"]).toBe("image/png");
});
