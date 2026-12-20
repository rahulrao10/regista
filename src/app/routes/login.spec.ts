import { test, expect } from "@playwright/test";

const TEST_EMAIL = process.env.TEST_EMAIL || "maya@studio.example";
const TEST_PASSWORD = process.env.TEST_PASSWORD || "Password123!";

test("AT-01: sign-in page renders Regista identity and redirects after authentication", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page).toHaveTitle("Regista · Sign in");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Plan with clarity\.\s*Execute with control\./);
  await expect(page.getByText("Need access? Contact your workspace administrator.")).toBeVisible();

  await page.getByLabel("Work email", { exact: true }).fill(TEST_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/w\/studio\/my-work/);
  await expect(page.getByRole("heading", { name: "My Work" })).toBeVisible();
});

test("AT-02 & AT-04 & AT-05: cross-view consistency across Overview, List, Board, and Planner", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Work email", { exact: true }).fill(TEST_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/w\/studio\/my-work/);
  await page.getByRole("link", { name: "Projects", exact: true }).click();

  // Open REG project -> Overview
  await page.getByRole("main").getByRole("link", { name: /Regista Core Platform/i }).click();
  await expect(page).toHaveURL(/\/w\/studio\/p\/REG\/overview/);
  await expect(page.getByText("Delivery status")).toBeVisible();
  await expect(page.getByText("Team workload")).toBeVisible();

  // Navigate to Board (5 columns)
  await page.getByRole("link", { name: "Board", exact: true }).click();
  await expect(page).toHaveURL(/\/w\/studio\/p\/REG\/board/);
  await expect(page.getByRole("region", { name: "To Do column" })).toBeVisible();
  await expect(page.getByRole("region", { name: "In Review column" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Closed column" })).toBeVisible();

  // Navigate to Work List & filter
  await page.getByRole("link", { name: "List", exact: true }).click();
  await expect(page).toHaveURL(/\/w\/studio\/p\/REG\/list/);
  await expect(page.getByRole("link", { name: "REG-4", exact: true })).toBeVisible();

  // Navigate to Planner & inspect reviewable run
  await page.getByRole("link", { name: "Planner", exact: true }).click();
  await expect(page).toHaveURL(/\/w\/studio\/p\/REG\/planner/);
  await page.getByRole("link", { name: /Release 1 Planner & Provenance/i }).click();
  await expect(page).toHaveURL(/\/w\/studio\/p\/REG\/planner\/run_review_01/);
  await expect(page.getByText("Draft work breakdown")).toBeVisible();
});
