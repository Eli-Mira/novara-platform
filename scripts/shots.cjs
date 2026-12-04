const [, , ...args] = process.argv;
const { chromium } = require(args[0]);
const config = JSON.parse(require("fs").readFileSync(args[1], "utf8"));
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--font-render-hinting=none"] });
  const page = await browser.newPage({ viewport: { width: config.width || 1440, height: config.height || 1000 } });
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
  await page.goto(config.base, { waitUntil: "networkidle" });
  await page.evaluate(() => { localStorage.setItem("novara_theme_v1", "paper"); });
  await page.reload({ waitUntil: "networkidle" });
  const demo = page.getByRole("button", { name: /demo admin/i });
  if (await demo.count()) { await demo.first().click(); }
  const signin = page.getByRole("button", { name: "Sign in", exact: true });
  if (await signin.count()) { await signin.first().click(); }
  await page.waitForSelector(".app-shell", { timeout: 15000 });
  for (const step of config.steps || []) {
    if (step.tab) { await page.locator(".nav-item", { hasText: step.tab }).first().click(); }
    if (step.evaluate) { await page.evaluate(step.evaluate); }
    await page.waitForTimeout(step.wait || 700);
    if (step.scroll !== undefined) { await page.evaluate((y) => window.scrollTo(0, y), step.scroll); await page.waitForTimeout(300); }
    if (step.out) { await page.screenshot({ path: step.out, fullPage: !!step.full }); console.log("SHOT", step.out); }
  }
  await browser.close();
})();