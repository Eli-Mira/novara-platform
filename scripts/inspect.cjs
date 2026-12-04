const { chromium } = require(process.argv[2]);
(async () => {
 const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
 const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
 await page.goto('http://localhost:5180/', { waitUntil: 'networkidle' });
 await page.getByRole('button', { name: /demo admin/i }).first().click();
 await page.getByRole('button', { name: 'Sign in', exact: true }).first().click();
 await page.waitForSelector('.app-shell');
 await page.locator('.nav-item', { hasText: 'Tasks' }).first().click();
 await page.waitForTimeout(600);
 console.log(await page.evaluate(() => {
   const head = document.querySelector('.tasks-view .page-head');
   const topbar = document.querySelector('.topbar');
   return {
     scrollY: window.scrollY,
     head: head ? { text: head.innerText, rect: head.getBoundingClientRect().toJSON(), display: getComputedStyle(head).display, opacity: getComputedStyle(head).opacity, color: getComputedStyle(head.querySelector('h1')).color } : null,
     topbar: topbar?.getBoundingClientRect().toJSON(),
     content: document.querySelector('.app-content')?.getBoundingClientRect().toJSON(),
     bodyWidth: document.body.scrollWidth,
     topbarStyle: { wrap: getComputedStyle(topbar).flexWrap, direction: getComputedStyle(topbar).flexDirection, display: getComputedStyle(topbar).display },
     children: Array.from(topbar.children).map((el) => ({ cls: el.className, rect: el.getBoundingClientRect().toJSON() })),
   };
 }));
 await browser.close();
})();