import type { AppSettings } from "../types";

export const desktop = window.api;
export const isMac = desktop?.platform === "darwin" ||
  (!desktop && /Mac|iPhone|iPad/.test(navigator.platform));

const defaults: AppSettings = {
  theme: "system",
  font: "inter",
  editorWidth: "medium",
  fontSize: 17,
};
const settingsKey = "pretty-md-settings";
let browserSettings = { ...defaults };
if (!desktop) {
  try {
    browserSettings = { ...defaults, ...JSON.parse(localStorage.getItem(settingsKey) || "{}") };
  } catch {
    // Storage can be unavailable or contain invalid JSON.
  }
}

export async function getSettings(): Promise<AppSettings> {
  return desktop ? desktop.getSettings() : browserSettings;
}

export async function setSettings(patch: Partial<AppSettings>): Promise<void> {
  if (desktop) {
    await desktop.setSettings(patch);
    return;
  }
  browserSettings = { ...browserSettings, ...patch };
  try {
    localStorage.setItem(settingsKey, JSON.stringify(browserSettings));
  } catch {
    // Keep preferences for this session if storage is unavailable.
  }
}

export function downloadMarkdown(name: string, markdown: string): void {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
