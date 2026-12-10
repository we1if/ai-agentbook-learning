import { chromium } from "@playwright/test";
const b = await chromium.launch({
  channel: "msedge",
  args: ["--disable-background-timer-throttling"],
});
const page = await b.newPage({ viewport: { width: 480, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
await page.goto("http://127.0.0.1:5302/", { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.evaluate(() => indexedDB.deleteDatabase("foundphone-studio"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(2000);
await page.locator('[aria-label="打开微信"]').first().click();
await page.waitForTimeout(600);
// 发现 tab → 朋友圈
await page.locator("button", { hasText: "发现" }).first().click();
await page.waitForTimeout(400);
await page.locator("button", { hasText: "朋友圈" }).first().click();
await page.waitForTimeout(500);
const n = await page.locator(".wx-moment-post").count();
console.log("朋友圈动态数:", n);
const text = await page.locator(".wx-moments").innerText();
const names = ["产品部小林", "行政部小陈", "在读阿柯", "运营部小周"];
for (const nm of names) console.log(nm, "出现:", text.includes(nm));
// 点开一条看评论（纠错+出处）
await page.locator(".wx-moment-post").first().click();
await page.waitForTimeout(500);
const detail = await page.locator("body").innerText();
console.log("详情含评论纠错:", detail.includes("小周：书里第 1 章原话"));
console.log("详情含正文:", detail.includes("两手空空"));
await page.screenshot({ path: "moments-dbg.png" });
console.log("ERRORS:", JSON.stringify(errors));
await b.close();
