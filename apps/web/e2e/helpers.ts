import { expect, type Page } from "@playwright/test";

export const SEED_OWNER = {
  email: "owner@officedrama.local",
  password: "Password123!",
  name: "Tanim Rahman",
};

export async function loginAsOwner(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(SEED_OWNER.email);
  await page.getByLabel("Password").fill(SEED_OWNER.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/organizations$/, { timeout: 15_000 });
}

export async function openSeededOrganization(page: Page): Promise<string> {
  await loginAsOwner(page);
  const card = page.getByRole("button", { name: /Acme Tech/ }).first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.click();
  await expect(page).toHaveURL(/\/organizations\/[0-9a-f-]+\/dashboard$/, { timeout: 15_000 });
  const url = new URL(page.url());
  const segments = url.pathname.split("/");
  return segments[2]!;
}

export function uniqueSlug(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}`;
}
