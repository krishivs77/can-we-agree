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
  await press(page, "Next: your turn");
  // The same friendship takes exactly as long in the challenge as in part 3.
  await pick(page, "Early 1, knows 5", "Late 7, knows 5");
  await press(page, "Add friendship");
  await press(page, "Ready");
  await page.getByLabel("200 or more").check();
  await skip(page);
  await title(page, "Together in 513 evenings.");
  await expect(page.getByText("You guessed 200 or more, and that’s what happened.")).toBeVisible();
  await expect(page.getByText("That’s the same as your one friendship.")).toBeVisible();
  await press(page, "Next: a more stubborn town");
  await skip(page);
  await title(page, "They settled. They didn’t agree.");
  await press(page, "Finish");
  await title(page, "So, can we agree?");
  await expect(page.getByText("They did, three ways. And once, they didn’t.")).toBeVisible();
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

  /**
   * Typing finds an entry in a native menu without opening it. WebKit stops typing at the first space, on any
   * page, and its arrow keys open a system popup that tests cannot reach. There, only getting to the menu is tested.
   */
  const choose = async (street: string, name: string) => {
    const chosen = menu(page, street).locator("option:checked");
    if (browserName === "webkit") {
      const value = await menu(page, street)
        .locator("option", { hasText: `${name},` })
        .getAttribute("value");
      await menu(page, street).selectOption(value);
    } else await page.keyboard.type(`${name},`);
    await expect(chosen).toHaveText(new RegExp(`^${name},`));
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
    await choose(street, street === "Early Street" ? "Early 1" : "Late 7");
  }
  await enter("Make them friends");
  await guess("Nothing much");
  await watch();
  await enter("Next: Olive, who won’t budge");
  await guess("Somewhere in between");
  await watch();
  await enter("Next: your turn");
  await enter("Ready");
  await expect(page.getByRole("status")).toHaveText(
    "Add a friendship first. With none, the streets never meet.",
  );
  for (const street of ["Early Street", "Late Street"]) {
    await page.getByRole("heading", { level: 1 }).focus();
    await reach(menu(page, street));
    await choose(street, street === "Early Street" ? "Early 4" : "Late 9");
  }
  await enter("Add friendship");
  await expect(button(page, "Add friendship")).toBeFocused();
  await enter("Remove Early 4 and Late 9");
  await expect(menu(page, "Early Street")).toBeFocused();
  await choose("Early Street", "Early 4");
  await reach(menu(page, "Late Street"));
  await choose("Late Street", "Late 9");
  await enter("Add friendship");
  await page.getByRole("heading", { level: 1 }).focus();
  await enter("Ready");
  await guess("100 to 199");
  await watch();
  await enter("Next: a more stubborn town");
  await reach(page.getByRole("slider"));
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("slider")).toHaveValue("1");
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

/** Skips quickly to part 5 with the documented first friendship. */
async function reachChallenge(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await press(page, "9:00");
  await page.getByLabel("They never settle").check();
  await press(page, "Watch");
  await press(page, "Next: two streets");
  await press(page, "Watch");
  await press(page, "Connect two people");
  await pickBy(page, "Early 1", "Late 7");
  await press(page, "Make them friends");
  await page.getByLabel("Nothing much").check();
  await press(page, "Watch");
  await press(page, "Next: Olive, who won’t budge");
  await page.getByLabel("They ignore Olive").check();
  await press(page, "Watch");
  await press(page, "Next: your turn");
}

/** Picks by name, whatever the menu says after it. */
async function pickBy(page: Page, early: string, late: string) {
  for (const [street, name] of [
    ["Early Street", early],
    ["Late Street", late],
  ] as const) {
    const option = menu(page, street).locator("option", { hasText: new RegExp(`${name}[,)]`) });
    await menu(page, street).selectOption((await option.getAttribute("value")) as string);
  }
}

async function befriend(page: Page, early: string, late: string) {
  await pickBy(page, early, late);
  await press(page, "Add friendship");
}

test("the friendship challenge: limits, tries and the best so far", async ({ page }) => {
  await reachChallenge(page);
  const status = page.getByRole("status");
  await press(page, "Add friendship");
  await expect(status).toHaveText("Choose one person on each street.");
  const five = [
    ["Early 4", "Late 9"],
    ["Early 8", "Late 3"],
    ["Early 12", "Late 17"],
    ["Early 17", "Late 12"],
  ] as const;
  for (const [early, late] of five) await befriend(page, early, late);
  await expect(status).toHaveText("Early 17 and you (Late 12) are friends. 4 of 5.");
  await befriend(page, "Early 4", "Late 9");
  await expect(status).toHaveText("They’re already friends.");
  await expect(page.locator("[data-number]")).toHaveCount(4);

  await press(page, "Ready");
  await title(page, "Four friendships.");
  await page.getByLabel("Fewer than 100").check();
  await press(page, "Watch");
  await title(page, "Together in 127 evenings.");
  await expect(page.getByText("You guessed fewer than 100.")).toBeVisible();
  await expect(page.getByText("That’s 386 fewer than one friendship. Dinner is still 7:32")).toBeVisible();

  await press(page, "Change friendships and try again");
  await befriend(page, "Early 19", "Late 6");
  await befriend(page, "Early 1", "Late 1");
  await expect(status).toHaveText("That’s all five. Remove one to add another.");
  await expect(page.locator(".links li")).toHaveCount(5);
  await press(page, "Watch");
  await title(page, "Together in 109 evenings.");
  await expect(page.getByRole("row", { name: "Your best before this 127" })).toBeVisible();

  // A slower try keeps the best, and the same set gives the same count.
  await press(page, "Change friendships and try again");
  await press(page, "Remove Early 19 and Late 6");
  await expect(button(page, "Remove Early 17 and you (Late 12)")).toBeFocused();
  await press(page, "Watch");
  await title(page, "Together in 127 evenings.");
  await expect(page.getByText("Your best is still 109.")).toBeVisible();

  await press(page, "Change friendships and try again");
  await press(page, "Clear all");
  await expect(status).toHaveText("All friendships cleared. Your best is still 109.");
  await press(page, "Watch");
  await expect(status).toHaveText("Add a friendship first. With none, the streets never meet.");
});

test("a stubborn town: slider, look-up, disagreement and agreement", async ({ page }) => {
  await reachChallenge(page);
  await befriend(page, "Early 1", "Late 7");
  await press(page, "Ready");
  await page.getByLabel("200 or more").check();
  await press(page, "Watch");
  await press(page, "Next: a more stubborn town");
  const slider = page.getByRole("slider");
  const fills = () =>
    page.locator("[data-person]").evaluateAll((people) => people.filter((p) => p.children.length > 1).length);

  // Shading, menus and tags all carry the same numbers. One other person has no stubbornness at all.
  expect(await fills()).toBe(38);
  await slider.fill("100");
  await page.locator("summary").click();
  await pickBy(page, "Early 1", "Late 15");
  await expect(menu(page, "Late Street").locator("option:checked")).toHaveText("Late 15, 100%");
  await expect(page.locator('[data-tag="Late 15, 100%"]')).toBeVisible();

  await press(page, "Watch");
  await title(page, "They settled. They didn’t agree.");
  // No table is drawn when there is no agreement.
  await expect(page.locator("[data-part=table]")).toHaveCount(0);
  await expect(page.getByText("You’re 92% stubborn.")).toBeVisible();

  // Moving the slider after a run puts everyone back at the start.
  await slider.fill("0");
  await title(page, "What if nobody wants to compromise?");
  await expect(page.getByRole("status")).toHaveText("Everyone is back at their first choice.");
  await expect(slider).toBeFocused();
  expect(await fills()).toBe(0);
  await press(page, "Watch");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("One dinner, around 7:3");
  await expect(page.locator("[data-part=table]")).toHaveCount(1);

  // Without friendships and without stubbornness, each street has its own table.
  await press(page, "Change something and try again");
  await press(page, "Clear all");
  await press(page, "Watch");
  await title(page, "Two dinners.");
  await expect(page.locator("[data-part=table]")).toHaveCount(2);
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
    await press(page, "Next: your turn");
    await check();
    await pickBy(page, "Early 4", "Late 9");
    await press(page, "Add friendship");
    await check();
    await press(page, "Ready");
    await page.getByLabel("200 or more").check();
    await press(page, "Watch");
    await check();
    await press(page, "Next: a more stubborn town");
    await check();
    await page.locator("summary").click();
    await check();
    await press(page, "Watch");
    await check();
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
