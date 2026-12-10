import { chromium } from "@playwright/test";
const b = await chromium.launch({
  channel: "msedge",
  args: ["--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
});
const page = await b.newPage({ viewport: { width: 480, height: 900 } });
await page.goto("http://127.0.0.1:5302/", { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.evaluate(() => indexedDB.deleteDatabase("foundphone-studio"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(2000);
await page.locator('[aria-label="打开微信"]').first().click();
await page.waitForTimeout(400);
await page.locator('[aria-label="微信菜单"]').first().click();
await page.waitForTimeout(300);
await page.locator("button", { hasText: "添加朋友" }).first().click();
await page.waitForTimeout(400);
await page.locator("button", { hasText: "自定义角色" }).first().click();
await page.waitForTimeout(400);
await page.locator('.wx-form input[placeholder*="角色名"]').fill("诸葛亮");
await page.locator(".wx-form textarea").fill("你是诸葛亮。");
await page.locator('.wx-form input[placeholder*="api.deepseek"]').fill("http://127.0.0.1:18999/v1");
await page.locator('.wx-form input[type="password"]').fill("test-key");
await page.locator('.wx-form input[placeholder*="deepseek-chat"]').fill("test-model");
await page.locator(".wx-form-actions button", { hasText: "保存" }).click();
await page.waitForTimeout(400);
await page.locator("button", { hasText: "诸葛亮" }).first().click();
await page.waitForTimeout(2500);
// 一直点继续，直到出现选择题（mock 课：4 开场 + 题干）
for (let i = 0; i < 10; i++) {
  if (await page.locator(".story-overlay").count()) break;
  const btn = await page.getByText("继续 ▸").count();
  if (!btn) break;
  await page.getByText("继续 ▸").click();
  await page.waitForTimeout(1300);
}
const overlay = await page.locator(".story-overlay").count();
const body = (await page.locator("body").innerText());
const eyebrow = overlay ? (await page.locator(".story-overlay .eyebrow").innerText()) : "";
console.log("overlay:", overlay, "| eyebrow:", eyebrow);
console.log("含角色名(诸葛亮):", eyebrow.includes("诸葛亮"), "| 含写死的尼克:", body.includes("尼克的提问") || body.includes("尼克现场点评"));
console.log("含点评句:", body.includes("现场点评"));
await page.screenshot({ path: "quiz-title-dbg.png" });
await b.close();
