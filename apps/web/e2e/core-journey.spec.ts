import { expect, test } from "@playwright/test";
import { SEED_OWNER, loginAsOwner, openSeededOrganization, uniqueSlug } from "./helpers";

test.describe("Core user journeys", () => {
  test("landing page presents the product and auth links", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /turn office life into a fun competition/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "Log in" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Get started" }).first()).toBeVisible();
  });

  test("login rejects bad credentials and accepts seeded owner", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(SEED_OWNER.email);
    await page.getByLabel("Password").fill("WrongPassword1");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible({ timeout: 10_000 });

    await page.getByLabel("Password").fill(SEED_OWNER.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/organizations$/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: /Acme Tech/ }).first()).toBeVisible({ timeout: 15_000 });
  });

  test("registration creates an account and lands on organizations", async ({ page }) => {
    const email = `e2e-${Date.now()}@example.test`;
    await page.goto("/register");
    await page.getByLabel("Full name").fill("E2E Tester");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Password123!");
    await page.getByLabel("Confirm password").fill("Password123!");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/organizations$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: /welcome, e2e/i })).toBeVisible();
  });

  test("owner creates an organization and lands on its dashboard", async ({ page }) => {
    await loginAsOwner(page);
    const slug = uniqueSlug("e2e-org");

    await page.getByRole("button", { name: /new organization/i }).click();
    await page.getByLabel("Name").fill(`E2E Org ${slug}`);
    await page.getByLabel("Slug").fill(slug);
    await page.getByRole("button", { name: "Create", exact: true }).click();

    await expect(page).toHaveURL(/\/organizations\/[0-9a-f-]+\/dashboard$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: `E2E Org ${slug}` })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main.getByText("Awards")).toBeVisible();
    await expect(main.getByText("Members")).toBeVisible();
  });

  test("owner can create an award in a seeded organization", async ({ page }) => {
    const orgId = await openSeededOrganization(page);
    await page.goto(`/organizations/${orgId}/awards`);

    const awardName = `E2E Award ${Date.now().toString(36)}`;
    await page.getByRole("button", { name: /new award/i }).click();
    await page.getByLabel("Name").fill(awardName);
    await page.getByLabel("Description").fill("Playwright created award");
    await page.getByRole("button", { name: "Create award" }).click();

    await expect(page.getByText(awardName)).toBeVisible({ timeout: 15_000 });
  });

  test("organization shell exposes navigation and organization switcher", async ({ page }) => {
    const orgId = await openSeededOrganization(page);

    await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Awards" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Rounds" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Leaderboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Employees" })).toBeVisible();

    await page.getByRole("link", { name: "Leaderboard" }).click();
    await expect(page).toHaveURL(new RegExp(`/organizations/${orgId}/leaderboard$`));
    await expect(page.getByRole("heading", { name: "Leaderboard" })).toBeVisible();
  });

  test("unauthenticated org routes redirect to login", async ({ page }) => {
    await page.goto("/organizations/00000000-0000-4000-8000-000000000001/dashboard");
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
  });

  test("forgot password page submits and shows a generic confirmation", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill("owner@officedrama.local");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText(/reset link is on its way/i)).toBeVisible({ timeout: 15_000 });
  });

  test("reset password page without a token shows an invalid link state", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByRole("heading", { name: "Invalid reset link" })).toBeVisible();
  });

  test("verify email page without a token reports an invalid link", async ({ page }) => {
    await page.goto("/verify-email");
    await expect(page.getByText(/verification link is invalid or has expired/i)).toBeVisible({ timeout: 15_000 });
  });

  test("owner can create a department in a seeded organization", async ({ page }) => {
    const orgId = await openSeededOrganization(page);
    await page.goto(`/organizations/${orgId}/departments`);

    const departmentName = `E2E Dept ${Date.now().toString(36)}`;
    await page.getByRole("button", { name: /new department/i }).click();
    await page.getByLabel("Name").fill(departmentName);
    await page.getByRole("button", { name: "Create department" }).click();

    await expect(page.getByText(departmentName)).toBeVisible({ timeout: 15_000 });
  });
});
