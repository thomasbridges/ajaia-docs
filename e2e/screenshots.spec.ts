import { expect, test, type Page } from "@playwright/test";

/**
 * Captures the README screenshots. Skipped unless SCREENSHOTS=1:
 *   SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts
 */
test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to capture screenshots");

const WELCOME = "/docs/00000000-0000-4000-8000-000000000001";
const PLANNING = "/docs/00000000-0000-4000-8000-000000000002";
const out = (name: string) => `docs/screenshots/${name}.png`;

async function signInAs(page: Page, name: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name: "Documents", level: 1 })).toBeVisible();
}

test.use({ viewport: { width: 1280, height: 860 } });

test("capture screenshots", async ({ page, browser }) => {
  await page.goto("/login");
  await page.screenshot({ path: out("01-login") });

  await signInAs(page, "Alice Johnson");
  await page.screenshot({ path: out("02-dashboard") });

  await page.goto(WELCOME);
  await expect(page.getByTestId("editor")).toBeVisible();
  await page.screenshot({ path: out("03-editor") });

  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("Bob Martinez")).toBeVisible();
  await page.screenshot({ path: out("04-share-dialog") });
  await page.keyboard.press("Escape");

  await page.goto(PLANNING);
  await expect(page.getByText(/View only\./)).toBeVisible();
  await page.screenshot({ path: out("05-view-only") });

  // Conflict: Bob (editor) and Alice edit the same doc from stale versions.
  const bobCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const bob = await bobCtx.newPage();
  await signInAs(bob, "Bob Martinez");
  await bob.goto(WELCOME);
  await page.goto(WELCOME);
  await expect(bob.getByTestId("editor")).toBeVisible();
  await expect(page.getByTestId("editor")).toBeVisible();

  await bob.getByTestId("editor").click();
  await bob.keyboard.press("End");
  await bob.keyboard.type(" Bob's edit.");
  await expect(bob.getByTestId("save-status")).toHaveAttribute("data-status", "saved", {
    timeout: 10_000,
  });

  await page.getByTestId("editor").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Alice's edit.");
  await expect(page.getByRole("alert").getByText("Someone else saved changes")).toBeVisible({
    timeout: 10_000,
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: out("06-conflict") });
  await page.getByRole("button", { name: /Keep mine/ }).click();
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", {
    timeout: 10_000,
  });
  await bobCtx.close();

  await signInAs(page, "Carol Nguyen");
  await page.goto(WELCOME);
  await expect(page.getByRole("heading", { name: "Document not found" })).toBeVisible();
  await page.screenshot({ path: out("07-not-found") });

  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, "Alice Johnson");
  await page.goto(WELCOME);
  await expect(page.getByTestId("editor")).toBeVisible();
  await page.screenshot({ path: out("08-mobile-editor") });
});
