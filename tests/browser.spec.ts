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

test("uses local editor fonts without downloading them on the home screen", async ({ page }) => {
  const errors: string[] = [];
  const origins = new Set<string>();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => origins.add(new URL(request.url()).origin));
  await page.reload();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(page.getByRole("heading", { name: "A clean place to write." })).toBeVisible();
  expect(await page.evaluate(() =>
    [...document.fonts].some((font) => font.status === "loaded")
  )).toBe(false);

  await page.getByRole("button", { name: "Try a sample" }).click();
  await expect(page.locator(".tiptap")).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(await page.evaluate(() =>
    [...document.fonts].some((font) => font.family.includes("Inter") && font.status === "loaded")
  )).toBe(true);
  expect([...origins]).toEqual([new URL(page.url()).origin]);
  expect(errors).toEqual([]);

  await page.getByRole("button", { name: "Close tab", exact: true }).click();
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

test("keeps a draft in the browser, restores it after reload, and downloads it", async ({ page }) => {
  const drafts = page.getByRole("region", { name: "Browser drafts" });
  await drafts.getByRole("button", { name: "Keep drafts in this browser" }).click();
  await expect(drafts).toContainText("Drafts are saved in this browser on this device.");

  await page.getByRole("button", { name: "New file" }).click();
  await page.getByRole("button", { name: /^View: Visual/ }).click();
  const markdown = "# Saturday notes\n\n- [ ] Bring a map";
  await page.locator(".cm-content").fill(markdown);
  await expect(page.getByText("Draft saved in this browser", { exact: true })).toBeVisible();

  await page.reload();
  await drafts.getByRole("button", { name: "Saturday notes.md", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saturday notes" })).toBeVisible();
  await expect(page.getByText("Draft saved in this browser", { exact: true })).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download Markdown/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Saturday notes.md");
  expect(await readFile(await download.path(), "utf8")).toBe(markdown);

  await page.getByRole("button", { name: "Close tab", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await drafts.getByRole("button", { name: "Delete browser draft Saturday notes.md" }).click();
  await expect(drafts.getByRole("button", { name: "Saturday notes.md", exact: true })).toHaveCount(0);
});

test("requires opt-in and clears stored drafts without closing the edited document", async ({ page }) => {
  await page.getByRole("button", { name: "New file" }).click();
  await page.getByRole("button", { name: /^View: Visual/ }).click();
  const source = page.locator(".cm-content");
  await source.fill("# Private note");
  await expect(page.getByText("Unsaved", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => Object.values(localStorage).some((value) =>
    value.includes("Private note")
  ))).toBe(false);

  await page.getByRole("button", { name: "Editor settings" }).click();
  const drafts = page.getByRole("region", { name: "Browser drafts" });
  await drafts.getByRole("button", { name: "Keep drafts in this browser" }).click();
  await expect(drafts.getByRole("button", { name: "Private note.md", exact: true })).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await drafts.getByRole("button", { name: "Turn off and clear drafts" }).click();
  await expect(drafts.getByRole("button", { name: "Keep drafts in this browser" })).toBeVisible();
  await expect(source).toContainText("Private note");
  expect(await page.evaluate(() => Object.values(localStorage).some((value) =>
    value.includes("Private note")
  ))).toBe(false);

  await page.keyboard.press("Escape");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Close tab", exact: true }).click();
  await page.reload();
  await expect(drafts.getByRole("button", { name: "Private note.md", exact: true })).toHaveCount(0);
});

test("keeps both edits when two browser tabs reopen the same draft", async ({ page, context }) => {
  await page.getByRole("button", { name: "Keep drafts in this browser" }).click();
  await page.getByRole("button", { name: "New file" }).click();
  await page.getByRole("button", { name: /^View: Visual/ }).click();
  await page.locator(".cm-content").fill("# Shared starting point");
  await expect(page.getByText("Draft saved in this browser", { exact: true })).toBeVisible();

  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByRole("button", { name: "Shared starting point.md", exact: true }).click();
  await other.getByRole("button", { name: /^View: Visual/ }).click();

  await page.locator(".cm-content").fill("# Edits from the first tab");
  await other.locator(".cm-content").fill("# Edits from the second tab");
  await other.getByRole("button", { name: "Editor settings" }).click();
  const drafts = other.getByRole("region", { name: "Browser drafts" });
  await expect(drafts.locator("li")).toHaveCount(2);
  const stored = await other.evaluate(() => Object.values(localStorage));
  expect(stored.some((value) => value.includes("Edits from the first tab"))).toBe(true);
  expect(stored.some((value) => value.includes("Edits from the second tab"))).toBe(true);
});

test("starts loading the visual editor from home and shows the sample while it loads", async ({ page }) => {
  const editorAsset = /\/assets\/Editor-[^/]+\.js$/;
  let releaseEditor: () => void = () => {};
  const waitForRelease = new Promise<void>((resolve) => {
    releaseEditor = resolve;
  });
  await page.route(editorAsset, async (route) => {
    await waitForRelease;
    await route.continue();
  });

  try {
    const editorRequested = page.waitForRequest(editorAsset);
    await page.reload({ waitUntil: "domcontentloaded" });
    await editorRequested;
    await page.getByRole("button", { name: "Try a sample" }).click();
    await expect(page.getByRole("heading", { name: "Field Notes from the Coast" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("Opening the editor…");
    await expect(page.locator(".tiptap")).toHaveCount(0);

    releaseEditor();
    await expect(page.locator(".tiptap")).toHaveAttribute("contenteditable", "true");
    await expect(page.getByRole("table")).toBeVisible();
  } finally {
    releaseEditor();
  }
});
