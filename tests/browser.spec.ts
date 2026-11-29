import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("./");
});

test("opens the sample and keeps source and visual edits in sync", async ({ page }) => {
  await page.getByRole("button", { name: "Try a sample" }).click();
  await expect(page.getByRole("heading", { name: "Field Notes from the Coast" })).toBeVisible();
  await expect(page.getByRole("table")).toContainText("Fishing boats");
  await expect(page.getByRole("checkbox").first()).toBeChecked();

  await page.getByRole("button", { name: /^View: Visual/ }).click();
  await page.getByRole("button", { name: /^View: Source/ }).click();
  const source = page.locator(".cm-content");
  await source.fill("# Revised route\n\n- [ ] Pack a map");
  await expect(page.getByRole("heading", { name: "Revised route" })).toBeVisible();
  await page.getByRole("checkbox").click();
  await expect(source).toContainText("- [x] Pack a map");
});

test("imports a local file, edits it, and downloads Markdown", async ({ page }) => {
  const fileChooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file", exact: true }).click();
  await (await fileChooser).setFiles({
    name: "itinerary.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Itinerary\n\nTake the train."),
  });
  await expect(page.getByRole("heading", { name: "Itinerary" })).toBeVisible();

  await page.getByRole("button", { name: /^View: Visual/ }).click();
  await page.locator(".cm-content").fill("# Updated itinerary\n\nTake the bus.");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download Markdown/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("itinerary.md");
  expect(await readFile(await download.path(), "utf8")).toBe("# Updated itinerary\n\nTake the bus.");
});

test("uses a slash command and confirms before discarding a dirty tab", async ({ page }) => {
  await page.getByRole("button", { name: "New file" }).click();
  const editor = page.locator(".tiptap");
  await editor.click();
  await page.keyboard.type("/table");
  await expect(page.getByRole("button", { name: /Table 3/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("table").locator("tr")).toHaveCount(3);

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Close tab", exact: true }).click();
  await expect(page.getByRole("table")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Close tab", exact: true }).click();
  await expect(page.getByRole("button", { name: "Try a sample" })).toBeVisible();
});

test("loads over a project subpath, keeps fonts local, and persists the theme", async ({ page }) => {
  const errors: string[] = [];
  const origins = new Set<string>();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => origins.add(new URL(request.url()).origin));
  await page.reload();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(page.getByRole("heading", { name: "A clean place to write." })).toBeVisible();
  expect(await page.evaluate(() =>
    [...document.fonts].some((font) => font.family.includes("Newsreader") && font.status === "loaded")
  )).toBe(true);
  expect([...origins]).toEqual([new URL(page.url()).origin]);
  expect(errors).toEqual([]);

  await page.getByTitle("Theme: system").click();
  await page.getByTitle("Theme: light").click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByTitle("Theme: dark")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("applies strikethrough with its documented keyboard shortcut", async ({ page }) => {
  await page.getByRole("button", { name: "New file" }).click();
  const editor = page.locator(".tiptap");
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  await editor.click();
  await page.keyboard.press(`${mod}+Shift+X`);
  await page.keyboard.type("Finished");
  await expect(editor.locator("s")).toHaveText("Finished");
  await page.getByRole("button", { name: /^Cheatsheet/ }).click();
  await expect(page.getByText("Strikethrough", { exact: true }).last()).toBeVisible();
});
