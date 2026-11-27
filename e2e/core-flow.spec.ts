import { expect, test, type Page } from "@playwright/test";

/**
 * The core product loop, across two users:
 * Alice creates and formats a document → it persists across reload → she
 * shares it view-only with Bob → Bob sees it under "Shared with me" and can't
 * edit → Carol (no access) gets a 404.
 */

async function signInAs(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name: "Documents", level: 1 })).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

test("create, format, persist, share view-only, enforce access", async ({ page }) => {
  const title = `E2E plan ${Date.now()}`;

  // --- Alice creates and formats a document --------------------------------
  await signInAs(page, "Alice Johnson");
  await page.getByRole("button", { name: "New document" }).click();
  await expect(page).toHaveURL(/\/docs\/[0-9a-f-]{36}$/);
  const docUrl = page.url();

  const titleInput = page.getByRole("textbox", { name: "Document title" });
  await titleInput.fill(title);
  await titleInput.press("Enter");

  const editor = page.getByTestId("editor");
  await editor.click();
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await page.keyboard.type("Bold intro");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await page.keyboard.press("Enter");
  await page.getByRole("combobox", { name: "Text style" }).selectOption("h2");
  await page.keyboard.type("Section heading");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Bulleted list" }).click();
  await page.keyboard.type("First point");

  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", {
    timeout: 10_000,
  });

  // --- Persistence: formatting and title survive a reload ------------------
  await page.reload();
  await expect(editor.locator("strong", { hasText: "Bold intro" })).toBeVisible();
  await expect(editor.locator("h2", { hasText: "Section heading" })).toBeVisible();
  await expect(editor.locator("ul li", { hasText: "First point" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Document title" })).toHaveValue(title);

  // --- Share view-only with Bob ---------------------------------------------
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Add people by email").fill("bob@ajaia.test");
  await dialog.getByLabel("Role", { exact: true }).selectOption("viewer");
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog.getByText("Bob Martinez")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  // Owned list shows it as shared.
  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  await signOut(page);

  // --- Bob sees it under "Shared with me", read-only -------------------------
  await signInAs(page, "Bob Martinez");
  const sharedSection = page.locator("section", {
    has: page.getByRole("heading", { name: /Shared with me/ }),
  });
  const row = sharedSection.getByRole("listitem").filter({ hasText: title });
  await expect(row).toBeVisible();
  await expect(row.getByText("View only")).toBeVisible();
  await expect(row.getByText(/Owned by Alice Johnson/)).toBeVisible();

  await row.getByRole("link").click();
  await expect(page.getByText(/View only\./)).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Formatting" })).toHaveCount(0);
  await expect(editor).toHaveAttribute("contenteditable", "false");
  await expect(page.getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
  await signOut(page);

  // --- Carol has no access: 404 ---------------------------------------------
  await signInAs(page, "Carol Nguyen");
  await page.goto(docUrl);
  await expect(page.getByRole("heading", { name: "Document not found" })).toBeVisible();

  // --- Clean up (keeps shared demo deployments tidy when run with E2E_BASE_URL)
  await signOut(page);
  await signInAs(page, "Alice Johnson");
  const res = await page.request.delete(`/api/documents/${docUrl.split("/").pop()}`);
  expect(res.status()).toBe(204);
});
